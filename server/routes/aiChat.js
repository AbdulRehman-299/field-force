import express from "express";
import mongoose from "mongoose";
import AiConversation from "../models/AiConversation.js";
import AiPendingAction from "../models/AiPendingAction.js";
import { protect } from "../middleware/auth.js";
import { rateLimit } from "../utils/security.js";
import { callN8n, isN8nConfigured, N8nError } from "../utils/n8n.js";
import { preloadForMessage, pickAction, newsletterWidget, fallbackNewsletter, fallbackReply } from "../utils/aiIntent.js";

const router = express.Router();
router.use(protect);

const MAX_MESSAGE_LENGTH = 2000;
const HISTORY_FOR_N8N = 10;
const NOT_CONFIGURED_REPLY =
  "The AI assistant isn't connected yet. Ask your administrator to set `N8N_WEBHOOK_URL` on the server, then try again.";

const messageLimiter = rateLimit({ windowMs: 60 * 1000, max: 20, message: "You're sending messages too quickly. Please wait a moment." });

function makeTitle(text) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;
}

function bearerToken(req) {
  return req.headers.authorization.split(" ")[1];
}

router.get("/conversations", async (req, res) => {
  try {
    const list = await AiConversation.find({ userId: req.user._id })
      .select("title createdAt updatedAt")
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();
    res.json(list.map((c) => ({ _id: c._id, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/conversations/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Conversation not found" });
    const conversation = await AiConversation.findOne({ _id: req.params.id, userId: req.user._id });
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    res.json(conversation);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete("/conversations/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Conversation not found" });
    const deleted = await AiConversation.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) return res.status(404).json({ message: "Conversation not found" });
    res.json({ message: "Conversation deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Marks a tour-plan widget as submitted so it cannot be submitted twice (even after a reload or on another device).
router.patch("/conversations/:id/messages/:messageId/submitted", async (req, res) => {
  try {
    const { id, messageId } = req.params;
    const planIds = Array.isArray(req.body.planIds) ? req.body.planIds.slice(0, 12).map(String) : [];
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(messageId) || !planIds.every((p) => mongoose.isValidObjectId(p))) {
      return res.status(400).json({ message: "Invalid request" });
    }
    const result = await AiConversation.updateOne(
      { _id: id, userId: req.user._id, messages: { $elemMatch: { _id: messageId, "metadata.type": { $in: ["TOUR_PLAN_WIDGET", "tour_plan_draft"] } } } },
      { $set: { "messages.$.metadata.payload.submitted": { at: new Date(), planIds } } }
    );
    if (!result.matchedCount) return res.status(404).json({ message: "Message not found" });
    res.json({ submitted: true, planIds });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/message", messageLimiter, async (req, res) => {
  try {
    const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
    if (!message) return res.status(400).json({ message: "Message cannot be empty" });
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters` });
    }

    let conversation = null;
    const { conversationId } = req.body;
    if (conversationId) {
      if (!mongoose.isValidObjectId(conversationId)) return res.status(404).json({ message: "Conversation not found" });
      conversation = await AiConversation.findOne({ _id: conversationId, userId: req.user._id });
      if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    } else {
      conversation = new AiConversation({ userId: req.user._id, title: makeTitle(message), messages: [] });
    }

    const history = conversation.messages.slice(-HISTORY_FOR_N8N).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));

    conversation.messages.push({ role: "user", content: message, metadata: { type: "text", payload: null } });
    await conversation.save();

    const convId = String(conversation._id);
    await AiPendingAction.deleteMany({ userId: req.user._id, conversationId: convId });

    // Live data for this user (stock, visit gaps, expenses ...), fetched with their own permissions.
    const pre = await preloadForMessage(req.user, message);

    let reply = null;
    let n8nError = null;
    if (isN8nConfigured()) {
      try {
        reply = await callN8n({
          message,
          conversationId: convId,
          userId: String(req.user._id),
          name: req.user.name,
          userName: req.user.name,
          role: req.user.role,
          territory: req.user.territory || "",
          currentDate: pre.context.today,
          today: pre.context.today,
          token: bearerToken(req),
          apiBaseUrl: process.env.AI_TOOLS_BASE_URL || "",
          language: pre.language,
          intents: pre.intents,
          context: pre.context,
          history,
        });
      } catch (err) {
        if (!(err instanceof N8nError)) throw err;
        n8nError = err;
      }
    }

    // Widgets: explicit n8n action first, then what the user's request deterministically produced, then tool-call stash.
    const stashed = await AiPendingAction.find({ userId: req.user._id, conversationId: convId }).sort({ createdAt: 1 }).lean();
    await AiPendingAction.deleteMany({ userId: req.user._id, conversationId: convId });
    const candidates = [...pre.widgets, ...stashed.map((s) => ({ type: s.type, payload: s.payload }))];

    let content = reply?.content || "";
    let action = reply?.action || null;

    if (!reply) {
      // n8n is not configured or failed: still answer from the database where we can.
      if (pre.task === "newsletter" && pre.summary) {
        action = newsletterWidget(fallbackNewsletter(pre.summary), pre.summary);
        content = pre.language === "ur" ? "Newsletter taiyar hai. Neeche copy ya download kar sakte hain." : "Your newsletter is ready. You can copy or download it below.";
      } else {
        action = pickAction(candidates);
        content = fallbackReply({ widgets: action ? [action] : [], language: pre.language, hadN8n: !n8nError }) || "";
      }
      if (!content && !action) {
        if (n8nError) return res.status(n8nError.status).json({ message: n8nError.message, conversationId: conversation._id });
        content = NOT_CONFIGURED_REPLY;
      }
    } else {
      if (pre.task === "newsletter" && !action && content.length > 150) {
        action = newsletterWidget(content, pre.summary);
        content = pre.language === "ur" ? `${action.payload.monthLabel || "Mahine"} ka newsletter taiyar hai. Neeche copy ya download kar sakte hain.` : `Your ${action.payload.monthLabel || "monthly"} newsletter is ready. You can copy or download it below.`;
      }
      if (!action) action = pickAction(candidates);
      if (!content) content = fallbackReply({ widgets: action ? [action] : [], language: pre.language }) || "I couldn't come up with a response. Please try rephrasing your question.";
    }

    conversation.messages.push({
      role: "assistant",
      content,
      metadata: { type: action?.type || "text", payload: action?.payload || null },
    });
    await conversation.save();

    const saved = conversation.messages[conversation.messages.length - 1];
    res.status(201).json({
      conversationId: conversation._id,
      title: conversation.title,
      message: saved,
      action: action ? { type: action.type, payload: action.payload } : null,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

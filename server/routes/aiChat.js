import express from "express";
import mongoose from "mongoose";
import AiConversation from "../models/AiConversation.js";
import { protect } from "../middleware/auth.js";
import { rateLimit } from "../utils/security.js";
import { callN8n, isN8nConfigured, N8nError } from "../utils/n8n.js";
import { ymd } from "../utils/dates.js";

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

// Marks a tour-plan draft card as submitted so it cannot be submitted twice (even after a reload or on another device).
router.patch("/conversations/:id/messages/:messageId/submitted", async (req, res) => {
  try {
    const { id, messageId } = req.params;
    const planIds = Array.isArray(req.body.planIds) ? req.body.planIds.slice(0, 12).map(String) : [];
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(messageId) || !planIds.every((p) => mongoose.isValidObjectId(p))) {
      return res.status(400).json({ message: "Invalid request" });
    }
    const result = await AiConversation.updateOne(
      { _id: id, userId: req.user._id, messages: { $elemMatch: { _id: messageId, "metadata.type": "tour_plan_draft" } } },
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

    const history = conversation.messages
      .slice(-HISTORY_FOR_N8N)
      .map((m) => ({ role: m.role, content: m.content }));

    conversation.messages.push({ role: "user", content: message, metadata: { type: "text", payload: null } });
    await conversation.save();

    let reply;
    if (!isN8nConfigured()) {
      reply = { content: NOT_CONFIGURED_REPLY, type: "text", payload: null };
    } else {
      try {
        reply = await callN8n({
          message,
          conversationId: String(conversation._id),
          userId: String(req.user._id),
          role: req.user.role,
          token: bearerToken(req),
          userName: req.user.name,
          territory: req.user.territory || "",
          today: ymd(new Date()),
          history,
        });
      } catch (err) {
        if (err instanceof N8nError) {
          return res.status(err.status).json({ message: err.message, conversationId: conversation._id });
        }
        throw err;
      }
    }

    if (!reply.content && reply.type === "text") {
      reply.content = "I couldn't come up with a response. Please try rephrasing your question.";
    }

    conversation.messages.push({
      role: "assistant",
      content: reply.content,
      metadata: { type: reply.type, payload: reply.payload },
    });
    await conversation.save();

    const saved = conversation.messages[conversation.messages.length - 1];
    res.status(201).json({
      conversationId: conversation._id,
      title: conversation.title,
      message: saved,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

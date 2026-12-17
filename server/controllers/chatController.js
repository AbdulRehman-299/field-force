import crypto from "crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import ChatConversation from "../models/ChatConversation.js";
import * as chatwoot from "../utils/chatwoot.js";

const MAX_MESSAGE_LENGTH = 4000;
const PREVIEW_LENGTH = 140;

const pairKeyFor = (a, b) => [String(a), String(b)].sort().join(":");

function toDate(value) {
  if (typeof value === "number") return new Date(value * 1000);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function respondError(res, err) {
  if (err instanceof chatwoot.ChatwootError) return res.status(err.status).json({ message: err.message });
  console.error(err);
  return res.status(500).json({ message: err.message });
}

function normalizeMessage(message, currentUserId) {
  const attrs = message.content_attributes || {};
  return {
    id: message.id,
    senderId: attrs.senderId || null,
    senderName: attrs.senderName || message.sender?.name || "Team member",
    senderRole: attrs.senderRole || null,
    content: message.content,
    createdAt: toDate(message.created_at).toISOString(),
    isMine: Boolean(attrs.senderId) && attrs.senderId === String(currentUserId),
  };
}

async function ensureLinkedContact(user) {
  if (user.chatwootContactId && user.chatwootSourceId) {
    return { contactId: user.chatwootContactId, sourceId: user.chatwootSourceId };
  }
  const link = await chatwoot.ensureContact(user);
  await User.findByIdAndUpdate(user._id, { chatwootContactId: link.contactId, chatwootSourceId: link.sourceId });
  return link;
}

async function recordLastMessage(chatwootConversationId, { id, content, senderId, createdAt }) {
  const conv = await ChatConversation.findOne({ chatwootConversationId }).select("participants").lean();
  const recipient = conv && senderId ? conv.participants.find((p) => String(p) !== String(senderId)) : null;
  await ChatConversation.updateOne(
    {
      chatwootConversationId,
      $or: [{ "lastMessage.chatwootMessageId": { $exists: false } }, { "lastMessage.chatwootMessageId": { $lt: id } }],
    },
    {
      ...(recipient ? { $inc: { [`unread.${recipient}`]: 1 } } : {}),
      $set: {
        lastMessage: {
          chatwootMessageId: id,
          content: content.length > PREVIEW_LENGTH ? `${content.slice(0, PREVIEW_LENGTH)}…` : content,
          senderId: senderId && mongoose.isValidObjectId(senderId) ? senderId : undefined,
          createdAt,
        },
      },
    }
  );
}

async function findOwnConversation(req, res) {
  const { conversationId } = req.params;
  const conversation = mongoose.isValidObjectId(conversationId)
    ? await ChatConversation.findOne({ _id: conversationId, participants: req.user._id })
    : null;
  if (!conversation) res.status(404).json({ message: "Conversation not found" });
  return conversation;
}

export async function getChatUsers(req, res) {
  try {
    const [users, conversations] = await Promise.all([
      User.find({ isActive: true, _id: { $ne: req.user._id } })
        .select("name role territory employeeCode")
        .sort({ name: 1 })
        .lean(),
      ChatConversation.find({ participants: req.user._id }).lean(),
    ]);

    const byRecipient = new Map();
    conversations.forEach((c) => {
      const other = c.participants.find((p) => String(p) !== String(req.user._id));
      if (other) byRecipient.set(String(other), c);
    });

    const result = users.map((u) => {
      const conv = byRecipient.get(String(u._id));
      const last = conv?.lastMessage;
      return {
        id: u._id,
        name: u.name,
        role: u.role,
        territory: u.territory,
        employeeCode: u.employeeCode,
        conversationId: conv?._id || null,
        unreadCount: Number((conv?.unread && conv.unread[String(req.user._id)]) || 0),
        lastMessage: last?.content ? { content: last.content, senderId: last.senderId || null, createdAt: last.createdAt } : null,
      };
    });

    result.sort((a, b) => {
      const at = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
      const bt = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
      return bt - at;
    });

    res.json(result);
  } catch (err) {
    respondError(res, err);
  }
}

export async function markRead(req, res) {
  try {
    const conversation = await findOwnConversation(req, res);
    if (!conversation) return;
    await ChatConversation.updateOne({ _id: conversation._id }, { $set: { [`unread.${req.user._id}`]: 0 } });
    res.json({ ok: true });
  } catch (err) {
    respondError(res, err);
  }
}

export async function unreadTotal(req, res) {
  try {
    const list = await ChatConversation.find({ participants: req.user._id }).select("unread").lean();
    const key = String(req.user._id);
    const total = list.reduce((s, c) => s + Number((c.unread && c.unread[key]) || 0), 0);
    res.json({ total });
  } catch (err) {
    respondError(res, err);
  }
}

export async function startConversation(req, res) {
  try {
    const { recipientId } = req.body;
    if (!mongoose.isValidObjectId(recipientId)) return res.status(400).json({ message: "A valid recipientId is required" });
    if (String(recipientId) === String(req.user._id)) {
      return res.status(400).json({ message: "You cannot start a chat with yourself" });
    }

    const recipient = await User.findOne({ _id: recipientId, isActive: true });
    if (!recipient) return res.status(404).json({ message: "Recipient not found" });

    const pairKey = pairKeyFor(req.user._id, recipient._id);
    let conversation = await ChatConversation.findOne({ pairKey });
    let created = false;

    if (!conversation) {
      const [me] = await Promise.all([ensureLinkedContact(req.user), ensureLinkedContact(recipient)]);
      const remote = await chatwoot.createConversation({
        contactId: me.contactId,
        sourceId: me.sourceId,
        customAttributes: { participantIds: pairKey, participants: `${req.user.name} / ${recipient.name}` },
      });
      try {
        conversation = await ChatConversation.create({
          participants: [req.user._id, recipient._id],
          pairKey,
          chatwootConversationId: remote.id,
          chatwootContactId: me.contactId,
        });
        created = true;
      } catch (err) {
        if (err.code !== 11000) throw err;
        conversation = await ChatConversation.findOne({ pairKey });
      }
    }

    res.status(created ? 201 : 200).json({
      conversationId: conversation._id,
      recipient: { id: recipient._id, name: recipient.name, role: recipient.role, territory: recipient.territory },
    });
  } catch (err) {
    respondError(res, err);
  }
}

export async function getMessages(req, res) {
  try {
    const conversation = await findOwnConversation(req, res);
    if (!conversation) return;

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const messages = await chatwoot.fetchMessages(conversation.chatwootConversationId, limit);
    res.json(messages.map((m) => normalizeMessage(m, req.user._id)));
  } catch (err) {
    respondError(res, err);
  }
}

export async function sendMessage(req, res) {
  try {
    const conversation = await findOwnConversation(req, res);
    if (!conversation) return;

    const content = typeof req.body.content === "string" ? req.body.content.trim() : "";
    if (!content) return res.status(400).json({ message: "Message cannot be empty" });
    if (content.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters` });
    }

    const sender = { senderId: String(req.user._id), senderName: req.user.name, senderRole: req.user.role };
    const message = await chatwoot.sendMessage(conversation.chatwootConversationId, {
      content,
      contentAttributes: sender,
    });

    await recordLastMessage(conversation.chatwootConversationId, {
      id: message.id,
      content,
      senderId: sender.senderId,
      createdAt: toDate(message.created_at),
    });

    res.status(201).json(normalizeMessage({ ...message, content_attributes: { ...message.content_attributes, ...sender } }, req.user._id));
  } catch (err) {
    respondError(res, err);
  }
}

function tokensMatch(received, expected) {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function handleWebhook(req, res) {
  const expected = process.env.CHATWOOT_WEBHOOK_TOKEN;
  if (expected && !tokensMatch(String(req.query.token || ""), expected)) {
    return res.status(401).json({ message: "Invalid webhook token" });
  }

  try {
    const event = req.body;
    const isChatMessage = event?.event === "message_created" && !event.private && event.content;
    const isChatType = ["incoming", "outgoing", 0, 1].includes(event?.message_type);

    if (isChatMessage && isChatType && event.conversation?.id) {
      await recordLastMessage(event.conversation.id, {
        id: event.id,
        content: event.content,
        senderId: event.content_attributes?.senderId,
        createdAt: toDate(event.created_at),
      });
    }
    res.json({ received: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Webhook processing failed" });
  }
}

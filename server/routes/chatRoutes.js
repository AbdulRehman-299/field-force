import express from "express";
import { protect } from "../middleware/auth.js";
import { getChatUsers, startConversation, getMessages, sendMessage, handleWebhook, markRead, unreadTotal } from "../controllers/chatController.js";

const router = express.Router();

router.post("/webhook", handleWebhook);

router.use(protect);
router.get("/users", getChatUsers);
router.get("/unread-count", unreadTotal);
router.post("/conversations", startConversation);
router.post("/conversations/:conversationId/read", markRead);
router.get("/conversations/:conversationId/messages", getMessages);
router.post("/conversations/:conversationId/messages", sendMessage);

export default router;

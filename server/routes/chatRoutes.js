import express from "express";
import { protect } from "../middleware/auth.js";
import { getChatUsers, startConversation, getMessages, sendMessage, handleWebhook } from "../controllers/chatController.js";

const router = express.Router();

router.post("/webhook", handleWebhook);

router.use(protect);
router.get("/users", getChatUsers);
router.post("/conversations", startConversation);
router.get("/conversations/:conversationId/messages", getMessages);
router.post("/conversations/:conversationId/messages", sendMessage);

export default router;

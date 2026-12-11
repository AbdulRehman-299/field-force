import mongoose from "mongoose";

// Widgets produced by AI tool calls while n8n is still thinking. /api/ai-chat/message picks them up and attaches
// them to the assistant reply, so the UI card never depends on the language model copying data correctly.
const aiPendingActionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    conversationId: { type: String, required: true },
    type: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now, expires: 600 },
  },
  { versionKey: false }
);

aiPendingActionSchema.index({ userId: 1, conversationId: 1 });

export default mongoose.model("AiPendingAction", aiPendingActionSchema);

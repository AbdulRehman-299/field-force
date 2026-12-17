import mongoose from "mongoose";

const chatConversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      validate: (v) => v.length === 2,
      required: true,
    },
    pairKey: { type: String, required: true, unique: true },
    chatwootConversationId: { type: Number, required: true, index: true },
    chatwootContactId: { type: Number, default: null },
    // unread message count per participant (key = user id)
    unread: { type: Map, of: Number, default: {} },
    lastMessage: {
      chatwootMessageId: { type: Number },
      content: { type: String },
      senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      createdAt: { type: Date },
    },
  },
  { timestamps: true }
);

chatConversationSchema.index({ participants: 1 });

export default mongoose.model("ChatConversation", chatConversationSchema);

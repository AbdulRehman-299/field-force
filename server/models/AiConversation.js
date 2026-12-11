import mongoose from "mongoose";

const aiMessageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, default: "" },
    metadata: {
      type: { type: String, enum: ["text", "INVENTORY_WIDGET", "TOUR_PLAN_WIDGET", "CSV_EXPORT", "NEWSLETTER_WIDGET", "tour_plan_draft", "csv_report", "newsletter"], default: "text" },
      payload: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: true }
);

const aiConversationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, default: "New chat" },
    messages: [aiMessageSchema],
  },
  { timestamps: true }
);

aiConversationSchema.index({ userId: 1, updatedAt: -1 });

export default mongoose.model("AiConversation", aiConversationSchema);

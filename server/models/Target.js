import mongoose from "mongoose";

const targetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    month: { type: String, required: true }, // "YYYY-MM"
    visits: { type: Number, default: 0 },
    units: { type: Number, default: 0 },
  },
  { timestamps: true }
);
targetSchema.index({ user: 1, month: 1 }, { unique: true });

export default mongoose.model("Target", targetSchema);

import mongoose from "mongoose";

const tourPlanEntrySchema = new mongoose.Schema(
  {
    contact: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true },
    date: { type: Date, required: true },
    visited: { type: Boolean, default: false },
    timeSlot: { type: String, default: "" },
    purpose: { type: String, default: "" },
    notes: { type: String, default: "" },
  },
  { _id: true }
);

const tourPlanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    month: { type: String, required: true }, // e.g. "2026-10"
    status: { type: String, enum: ["Draft", "Pending", "Approved", "Rejected"], default: "Draft" },
    entries: [tourPlanEntrySchema],
    managerComment: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("TourPlan", tourPlanSchema);

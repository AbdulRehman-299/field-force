import mongoose from "mongoose";

const callLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    contact: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true },
    tourPlan: { type: mongoose.Schema.Types.ObjectId, ref: "TourPlan", default: null },
    productsDiscussed: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    samplesGiven: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
        quantity: { type: Number, default: 0 },
      },
    ],
    productsSold: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
        quantity: { type: Number, default: 0, min: 0 },
      },
    ],
    // GPS captured silently when the MR submits the report.
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    distanceMeters: { type: Number, default: null },
    verification: { type: String, enum: ["Verified", "Flagged", "Rejected"], default: "Verified" },
    flagReason: { type: String, default: "" },
    unplanned: { type: Boolean, default: false },
    jointVisit: { type: Boolean, default: false },
    comments: [
      {
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        byName: { type: String, default: "" },
        text: { type: String, default: "" },
        at: { type: Date, default: Date.now },
      },
    ],
    rejectReason: { type: String, default: "" },
    rejectedAt: { type: Date, default: null },
    notes: { type: String, default: "" },
    visitDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("CallLog", callLogSchema);

import mongoose from "mongoose";

const stockSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    quantity: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);
stockSchema.index({ user: 1, product: 1 }, { unique: true });

export default mongoose.model("SampleStock", stockSchema);

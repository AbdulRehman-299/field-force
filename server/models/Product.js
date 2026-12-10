import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    category: { type: String, default: "" },
    description: { type: String, default: "" },
    price: { type: Number, default: 0, min: 0 }, // Rs. per pack
  },
  { timestamps: true }
);

export default mongoose.model("Product", productSchema);

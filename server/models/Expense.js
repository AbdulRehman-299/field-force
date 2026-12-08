import mongoose from "mongoose";

const expenseSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: Date, required: true },
    category: { type: String, enum: ["Travel", "Fuel", "Food", "Other"], required: true },
    amount: { type: Number, required: true },
    description: { type: String, default: "" },
    status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending" },
    managerComment: { type: String, default: "" },
    receiptImage: { type: String, default: "" },
    distanceKm: { type: Number, default: null },
    overLimit: { type: Boolean, default: false },
    limitNote: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("Expense", expenseSchema);

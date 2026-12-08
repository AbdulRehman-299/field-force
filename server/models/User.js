import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    passwordCipher: { type: String, default: "", select: false },
    chatwootContactId: { type: Number, default: null },
    chatwootSourceId: { type: String, default: null },
    role: { type: String, enum: ["MR", "Manager", "Admin"], required: true },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    territory: { type: String, default: "" },
    employeeCode: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);

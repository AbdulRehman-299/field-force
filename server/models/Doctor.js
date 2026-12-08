import mongoose from "mongoose";

const doctorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    type: { type: String, enum: ["Doctor", "Chemist"], default: "Doctor" },
    specialty: { type: String, default: "" },
    clinicName: { type: String, default: "" },
    address: { type: String, default: "" },
    territory: { type: String, default: "" },
    classification: { type: String, enum: ["", "A", "B", "C"], default: "" },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

export default mongoose.model("Doctor", doctorSchema);

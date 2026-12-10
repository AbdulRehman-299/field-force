import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true }, // "YYYY-MM-DD"
    punchIn: { type: Date, default: null },
    punchOut: { type: Date, default: null },
    punchInLatitude: { type: Number, default: null },
    punchInLongitude: { type: Number, default: null },
    punchInDistanceMeters: { type: Number, default: null },
    late: { type: Boolean, default: false },
    locationFlag: { type: Boolean, default: false },
    flagReason: { type: String, default: "" },
  },
  { timestamps: true }
);

attendanceSchema.index({ user: 1, date: 1 }, { unique: true });

export default mongoose.model("Attendance", attendanceSchema);

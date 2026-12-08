import mongoose from "mongoose";

// Single global settings document (auto-created with defaults on first read).
const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: "global", unique: true },
    officeName: { type: String, default: "Head Office" },
    officeLatitude: { type: Number, default: 31.515285 },
    officeLongitude: { type: Number, default: 74.3456917 },
    punchInRadiusMeters: { type: Number, default: 200 },
    enforcePunchIn: { type: Boolean, default: true },
    lateAfter: { type: String, default: "10:00" },
    leaveQuotaPerYear: { type: Number, default: 20 },
    weekendDays: { type: [Number], default: [0] }, // 0 = Sunday
    holidays: [{ date: String, name: String }],
    // 0 means "no limit" for that category.
    expenseLimits: {
      Travel: { type: Number, default: 0 },
      Fuel: { type: Number, default: 0 },
      Food: { type: Number, default: 0 },
      Other: { type: Number, default: 0 },
    },
    ratePerKm: { type: Number, default: 25 },
  },
  { timestamps: true }
);

export default mongoose.model("Settings", settingsSchema);

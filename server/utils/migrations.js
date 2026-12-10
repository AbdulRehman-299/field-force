import Product from "../models/Product.js";
import Attendance from "../models/Attendance.js";
import { getSettings } from "./settings.js";
import { localParts } from "./dates.js";

// Temporary starting prices (Rs. per pack), roughly in line with Pakistani retail prices for similar
// products. Only applied to products whose price is still 0, so an Admin's own prices are never overwritten.
const STARTER_PRICES = {
  "cardizem 50mg": 450,
  "lipovas 10mg": 380,
  "neurobion forte": 520,
  "panadex 500mg": 120,
  "gastrol-d": 260,
  "respira syrup": 210,
};
const DEFAULT_BY_CATEGORY = { cardiology: 420, neurology: 480, gastroenterology: 250, respiratory: 220, general: 150 };

export async function ensureProductPrices() {
  try {
    const products = await Product.find({ $or: [{ price: 0 }, { price: null }, { price: { $exists: false } }] });
    let n = 0;
    for (const p of products) {
      const price = STARTER_PRICES[String(p.name).trim().toLowerCase()] ?? DEFAULT_BY_CATEGORY[String(p.category || "").trim().toLowerCase()] ?? 200;
      await Product.updateOne({ _id: p._id }, { $set: { price } });
      n++;
    }
    if (n) console.log(`Migration: set starter prices on ${n} product(s). Admin can change them in Master Data.`);
  } catch (err) {
    console.error("price migration failed:", err.message);
  }
}

// One-time reset (v8.1): clears any attendance already recorded for TODAY so everyone starts the new
// punch-in system fresh. Runs once only (remembered in Settings); earlier days are never touched.
export async function resetTodayAttendanceOnce() {
  try {
    const settings = await getSettings();
    if (settings.todayAttendanceResetDone) return;
    const today = localParts(new Date(), settings.utcOffsetMinutes ?? 300).ymd;
    const r = await Attendance.deleteMany({ date: today });
    settings.todayAttendanceResetDone = true;
    await settings.save();
    console.log(`Migration: cleared ${r.deletedCount} attendance record(s) for ${today}. Everyone can punch in fresh today.`);
  } catch (err) {
    console.error("attendance reset failed:", err.message);
  }
}

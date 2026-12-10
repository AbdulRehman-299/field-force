import Settings from "../models/Settings.js";

export async function getSettings() {
  let s = await Settings.findOne({ key: "global" });
  if (!s) s = await Settings.create({ key: "global" });
  // v8 one-time migration: the company cut-off is 9:00 (older settings documents had 10:00).
  if (!s.migratedV8) {
    if (s.lateAfter === "10:00") s.lateAfter = "09:00";
    s.migratedV8 = true;
    await s.save();
  }
  return s;
}

import Settings from "../models/Settings.js";

export async function getSettings() {
  let s = await Settings.findOne({ key: "global" });
  if (!s) s = await Settings.create({ key: "global" });
  return s;
}

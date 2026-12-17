import User from "../models/User.js";

const PREFIX = { MR: "MR", Manager: "MGR", Admin: "ADM" };

// Next code for a role: take the highest number already used with that role's prefix and add one
// (MR005 -> MR006, MGR001 -> MGR002, ADM001 -> ADM002). Numbers never go backwards.
export async function nextEmployeeCode(role) {
  const prefix = PREFIX[role] || "EMP";
  const users = await User.find({ employeeCode: new RegExp(`^${prefix}\\d+$`, "i") }).select("employeeCode").lean();
  let max = 0;
  for (const u of users) {
    const n = parseInt(String(u.employeeCode).slice(prefix.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

// Gives a code to any existing user that has none (oldest first), so nobody is left blank.
export async function backfillEmployeeCodes() {
  try {
    const missing = await User.find({ $or: [{ employeeCode: "" }, { employeeCode: null }, { employeeCode: { $exists: false } }] }).sort({ createdAt: 1 });
    for (const u of missing) {
      u.employeeCode = await nextEmployeeCode(u.role);
      await u.save();
    }
    if (missing.length) console.log(`Migration: assigned employee codes to ${missing.length} user(s).`);
  } catch (err) {
    console.error("employee code backfill failed:", err.message);
  }
}

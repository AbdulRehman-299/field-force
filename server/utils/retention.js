import CallLog from "../models/CallLog.js";
import Attendance from "../models/Attendance.js";

// Privacy: strip stored GPS coordinates from records older than RETENTION_DAYS (default 365; 0 disables).
export async function runRetention() {
  const days = process.env.RETENTION_DAYS === undefined ? 365 : Number(process.env.RETENTION_DAYS);
  if (!days || days < 1) return;
  const cutoff = new Date(Date.now() - days * 86400000);
  try {
    const a = await CallLog.updateMany({ visitDate: { $lt: cutoff }, latitude: { $ne: null } }, { $set: { latitude: null, longitude: null } });
    const b = await Attendance.updateMany({ createdAt: { $lt: cutoff }, punchInLatitude: { $ne: null } }, { $set: { punchInLatitude: null, punchInLongitude: null } });
    if (a.modifiedCount || b.modifiedCount) console.log(`Retention: cleared GPS from ${a.modifiedCount} visits and ${b.modifiedCount} attendance records.`);
  } catch (err) {
    console.error("retention failed:", err.message);
  }
}

export function scheduleRetention() {
  runRetention();
  setInterval(runRetention, 24 * 3600 * 1000).unref();
}

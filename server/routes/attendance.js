import express from "express";
import Attendance from "../models/Attendance.js";
import User from "../models/User.js";
import LeaveRequest from "../models/LeaveRequest.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { distanceInMeters } from "../utils/geo.js";
import { getSettings } from "../utils/settings.js";
import { isLate, currentMonth, localParts } from "../utils/dates.js";
import { computeDays, summarize, RED_STATUSES } from "../utils/attendanceStatus.js";
import { notify } from "../utils/notify.js";

const router = express.Router();
router.use(protect);

const todayKey = (settings) => localParts(new Date(), settings.utcOffsetMinutes ?? 300).ymd;
const startKey = (user, settings) => (user.createdAt ? localParts(user.createdAt, settings.utcOffsetMinutes ?? 300).ymd : "");

// Which MRs can the caller see? Manager: own team. Admin: every active MR.
async function scopeUsers(req) {
  const filter = req.user.role === "Manager" ? { manager: req.user._id, role: "MR", isActive: true } : { role: "MR", isActive: true };
  return User.find(filter).select("name employeeCode territory createdAt manager").sort({ name: 1 });
}

router.get("/today", allowRoles("MR"), async (req, res) => {
  const settings = await getSettings();
  const record = await Attendance.findOne({ user: req.user._id, date: todayKey(settings) });
  res.json(record || null);
});

// Today's state plus the contact point the MR must punch in at.
router.get("/status", allowRoles("MR"), async (req, res) => {
  try {
    const settings = await getSettings();
    const date = todayKey(settings);
    const record = await Attendance.findOne({ user: req.user._id, date });
    const leaves = await LeaveRequest.find({ user: req.user._id, status: "Approved" });
    const days = computeDays({ month: date.slice(0, 7), records: record ? [record] : [], leaves, settings, startFrom: date });
    res.json({
      date,
      status: days[0]?.status || "Pending",
      record,
      contactPoint: { name: settings.officeName, latitude: settings.officeLatitude, longitude: settings.officeLongitude, radius: settings.punchInRadiusMeters },
      lateAfter: settings.lateAfter,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/mine", allowRoles("MR"), async (req, res) => {
  try {
    res.json(await Attendance.find({ user: req.user._id }).sort({ date: -1 }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Punch in at the contact point. Never blocked: a late or wrong-location punch-in is saved and flagged red.
router.post("/punch-in", allowRoles("MR"), async (req, res) => {
  try {
    const settings = await getSettings();
    const date = todayKey(settings);
    let record = await Attendance.findOne({ user: req.user._id, date });
    if (record && record.punchIn) return res.status(400).json({ message: "You have already punched in today." });

    const lat = Number(req.body?.latitude);
    const lng = Number(req.body?.longitude);
    const hasGps = req.body?.latitude !== undefined && req.body?.latitude !== null && req.body?.latitude !== "" && Number.isFinite(lat) && Number.isFinite(lng);
    const distance = hasGps ? distanceInMeters(lat, lng, settings.officeLatitude, settings.officeLongitude) : null;
    const wrong = !hasGps || distance > settings.punchInRadiusMeters;
    const now = req.body?.at && Date.parse(req.body.at) && Date.now() - Date.parse(req.body.at) < 36 * 3600 * 1000 ? new Date(req.body.at) : new Date();
    const late = isLate(now, settings.lateAfter, settings.utcOffsetMinutes ?? 300);

    const reasons = [];
    if (late) reasons.push(`Punched in after ${settings.lateAfter}.`);
    if (!hasGps) reasons.push("Location was not shared.");
    else if (wrong) reasons.push(`${distance} m from ${settings.officeName} (limit ${settings.punchInRadiusMeters} m).`);

    const extra = {
      punchIn: now,
      punchInLatitude: hasGps ? lat : null,
      punchInLongitude: hasGps ? lng : null,
      punchInDistanceMeters: distance,
      late,
      locationFlag: wrong,
      flagReason: reasons.join(" "),
    };
    if (!record) record = await Attendance.create({ user: req.user._id, date, ...extra });
    else {
      Object.assign(record, extra);
      await record.save();
    }
    if ((late || wrong) && req.user.manager) {
      await notify(req.user.manager, {
        title: late && wrong ? "Late punch-in at wrong location" : late ? "Late punch-in" : "Punch-in at wrong location",
        text: `${req.user.name}: ${reasons.join(" ")}`,
        link: "/manager/attendance",
        type: "attendance",
      });
    }
    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Kept only so old clients do not break; the app no longer uses punch-out.
router.post("/punch-out", allowRoles("MR"), async (req, res) => {
  try {
    const settings = await getSettings();
    const record = await Attendance.findOne({ user: req.user._id, date: todayKey(settings) });
    if (!record || !record.punchIn) return res.status(400).json({ message: "You haven't punched in today" });
    record.punchOut = new Date();
    await record.save();
    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

async function resolveTarget(req, res) {
  if (req.user.role === "MR" || !req.query.user) return req.user;
  const target = await User.findById(req.query.user).select("name manager createdAt role");
  if (!target) { res.status(404).json({ message: "User not found" }); return null; }
  if (req.user.role === "Manager" && String(target.manager) !== String(req.user._id)) { res.status(403).json({ message: "Forbidden" }); return null; }
  return target;
}

// Day-by-day record for a month: status of every day, so missed and late days are never lost.
router.get("/history", async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : currentMonth();
    const target = await resolveTarget(req, res);
    if (!target) return;
    const settings = await getSettings();
    const [records, leaves] = await Promise.all([
      Attendance.find({ user: target._id, date: { $regex: `^${month}` } }),
      LeaveRequest.find({ user: target._id, status: "Approved" }),
    ]);
    const days = computeDays({ month, records, leaves, settings, startFrom: startKey(target, settings) });
    res.json({ month, days: days.reverse(), summary: summarize(days), lateAfter: settings.lateAfter, contactPoint: settings.officeName });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Monthly summary (kept for the MR attendance page and user detail)
router.get("/summary", async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : currentMonth();
    const target = await resolveTarget(req, res);
    if (!target) return;
    const settings = await getSettings();
    const [records, leaves] = await Promise.all([
      Attendance.find({ user: target._id, date: { $regex: `^${month}` } }),
      LeaveRequest.find({ user: target._id, status: "Approved" }),
    ]);
    const days = computeDays({ month, records, leaves, settings, startFrom: startKey(target, settings) });
    const s = summarize(days);
    res.json({
      month,
      workingDays: days.length - s.offDays,
      present: s.present,
      onTime: s.onTime,
      late: s.late,
      wrongLocation: s.wrongLocation,
      absent: s.missed,
      missed: s.missed,
      leaveDays: s.leaveDays,
      holidays: s.offDays,
      holidayList: settings.holidays || [],
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Manager (own team) / Admin (everyone): who punched in on a day, who was late, wrong place or missing.
router.get("/overview", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    const settings = await getSettings();
    const today = todayKey(settings);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || "") ? req.query.date : today;
    const month = date.slice(0, 7);
    const users = await scopeUsers(req);
    const ids = users.map((u) => u._id);
    const [records, leaves] = await Promise.all([
      Attendance.find({ user: { $in: ids }, date: { $regex: `^${month}` } }),
      LeaveRequest.find({ user: { $in: ids }, status: "Approved" }),
    ]);
    const rows = users.map((u) => {
      const mine = records.filter((r) => String(r.user) === String(u._id));
      const myLeaves = leaves.filter((l) => String(l.user) === String(u._id));
      // classify the chosen day with "now" pinned to that day (a past day is judged as finished)
      const pinned = date === today ? new Date() : new Date(`${date}T23:59:00Z`);
      const dayList = computeDays({ month, records: mine, leaves: myLeaves, settings, now: pinned, startFrom: startKey(u, settings) });
      const day = dayList.find((d) => d.date === date);
      const monthDays = computeDays({ month, records: mine, leaves: myLeaves, settings, startFrom: startKey(u, settings) });
      return {
        user: { _id: u._id, name: u.name, employeeCode: u.employeeCode, territory: u.territory },
        status: day?.status || "Before joining",
        flagged: day ? RED_STATUSES.has(day.status) : false,
        punchIn: day?.punchIn || null,
        distanceMeters: day?.distanceMeters ?? null,
        flagReason: day?.flagReason || "",
        month: summarize(monthDays),
      };
    });
    const count = (f) => rows.filter(f).length;
    res.json({
      date,
      lateAfter: settings.lateAfter,
      contactPoint: settings.officeName,
      totals: {
        total: rows.length,
        onTime: count((r) => r.status === "On time"),
        flagged: count((r) => r.flagged),
        notPunched: count((r) => r.status === "Missed" || r.status === "Not punched in"),
      },
      rows,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Manager/Admin: raw team attendance for a given date (older endpoint, unchanged shape)
router.get("/", async (req, res) => {
  try {
    const settings = await getSettings();
    const date = req.query.date || todayKey(settings);
    let userFilter = {};
    if (req.user.role === "Manager") {
      const team = await User.find({ manager: req.user._id }).select("_id");
      userFilter = { _id: { $in: team.map((t) => t._id) } };
    }
    const users = await User.find(userFilter).select("_id name employeeCode");
    const records = await Attendance.find({ date, user: { $in: users.map((u) => u._id) } });
    res.json(users.map((u) => ({ user: u, record: records.find((r) => String(r.user) === String(u._id)) || null })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

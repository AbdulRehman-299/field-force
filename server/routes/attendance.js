import express from "express";
import Attendance from "../models/Attendance.js";
import User from "../models/User.js";
import LeaveRequest from "../models/LeaveRequest.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { distanceInMeters } from "../utils/geo.js";
import { getSettings } from "../utils/settings.js";
import { isLate, currentMonth } from "../utils/dates.js";

const router = express.Router();
router.use(protect);

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

router.get("/today", allowRoles("MR"), async (req, res) => {
  const record = await Attendance.findOne({ user: req.user._id, date: todayStr() });
  res.json(record || null);
});

router.get("/mine", allowRoles("MR"), async (req, res) => {
  try {
    const records = await Attendance.find({ user: req.user._id }).sort({ date: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/punch-in", allowRoles("MR"), async (req, res) => {
  try {
    const date = todayStr();
    let record = await Attendance.findOne({ user: req.user._id, date });
    if (record && record.punchIn) {
      return res.status(400).json({ message: "Already punched in today" });
    }
    const settings = await getSettings();
    const lat = Number(req.body?.latitude);
    const lng = Number(req.body?.longitude);
    const hasGps = req.body?.latitude !== undefined && req.body?.latitude !== null && req.body?.latitude !== "" && Number.isFinite(lat) && Number.isFinite(lng);
    let distance = null;
    if (hasGps) distance = distanceInMeters(lat, lng, settings.officeLatitude, settings.officeLongitude);
    if (settings.enforcePunchIn) {
      if (!hasGps) {
        return res.status(400).json({ message: "Location is required to punch in. Please allow location access and try again." });
      }
      if (distance > settings.punchInRadiusMeters) {
        return res.status(400).json({
          message: `You are ${distance} m from ${settings.officeName}. Punch-in is allowed within ${settings.punchInRadiusMeters} m.`,
        });
      }
    }
    const now = new Date();
    const extra = {
      punchIn: now,
      punchInLatitude: hasGps ? lat : null,
      punchInLongitude: hasGps ? lng : null,
      punchInDistanceMeters: distance,
      late: isLate(now, settings.lateAfter),
    };
    if (!record) record = await Attendance.create({ user: req.user._id, date, ...extra });
    else {
      Object.assign(record, extra);
      await record.save();
    }
    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/punch-out", allowRoles("MR"), async (req, res) => {
  try {
    const date = todayStr();
    const record = await Attendance.findOne({ user: req.user._id, date });
    if (!record || !record.punchIn) {
      return res.status(400).json({ message: "You haven't punched in today" });
    }
    record.punchOut = new Date();
    await record.save();
    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Monthly summary: present / late / absent / leave / holidays (MR = self; Manager/Admin pass ?user=)
router.get("/summary", async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : currentMonth();
    let userId = req.user._id;
    if (req.user.role !== "MR" && req.query.user) {
      const target = await User.findById(req.query.user).select("manager");
      if (!target) return res.status(404).json({ message: "User not found" });
      if (req.user.role === "Manager" && String(target.manager) !== String(req.user._id)) return res.status(403).json({ message: "Forbidden" });
      userId = target._id;
    }
    const settings = await getSettings();
    const [y, m] = month.split("-").map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const now = new Date();
    const records = await Attendance.find({ user: userId, date: { $regex: `^${month}` } });
    const leaves = await LeaveRequest.find({ user: userId, status: "Approved" });
    const holidays = new Map((settings.holidays || []).map((h) => [h.date, h.name]));
    const present = new Set(records.filter((r) => r.punchIn).map((r) => r.date));
    const late = records.filter((r) => r.late).length;
    const leaveDates = new Set();
    for (const l of leaves) {
      const d = new Date(l.fromDate); d.setHours(0, 0, 0, 0);
      const to = new Date(l.toDate); to.setHours(0, 0, 0, 0);
      while (d <= to) {
        leaveDates.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
        d.setDate(d.getDate() + 1);
      }
    }
    let absent = 0, leaveDays = 0, holidayCount = 0, workingDays = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(y, m - 1, day);
      const key = `${month}-${String(day).padStart(2, "0")}`;
      const isHoliday = holidays.has(key) || (settings.weekendDays || []).includes(dt.getDay());
      if (isHoliday) { holidayCount++; continue; }
      workingDays++;
      if (present.has(key)) continue;
      if (leaveDates.has(key)) { leaveDays++; continue; }
      if (dt <= now && key !== todayStr()) absent++;
    }
    res.json({ month, workingDays, present: present.size, late, absent, leaveDays, holidays: holidayCount, holidayList: settings.holidays || [] });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Manager/Admin: team attendance for a given date
router.get("/", async (req, res) => {
  try {
    const date = req.query.date || todayStr();
    let userFilter = {};
    if (req.user.role === "Manager") {
      const team = await User.find({ manager: req.user._id }).select("_id");
      userFilter = { _id: { $in: team.map((t) => t._id) } };
    }
    const users = await User.find(userFilter).select("_id name employeeCode");
    const records = await Attendance.find({ date, user: { $in: users.map((u) => u._id) } });
    const merged = users.map((u) => ({
      user: u,
      record: records.find((r) => String(r.user) === String(u._id)) || null,
    }));
    res.json(merged);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

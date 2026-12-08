import express from "express";
import User from "../models/User.js";
import CallLog from "../models/CallLog.js";
import Expense from "../models/Expense.js";
import TourPlan from "../models/TourPlan.js";
import Attendance from "../models/Attendance.js";
import Doctor from "../models/Doctor.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect);

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// MR dashboard summary
router.get("/mr", allowRoles("MR"), async (req, res) => {
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const visitsThisMonth = await CallLog.countDocuments({
    user: req.user._id,
    visitDate: { $gte: startOfMonth },
    verification: { $ne: "Rejected" },
  });
  const pendingExpenses = await Expense.countDocuments({ user: req.user._id, status: "Pending" });
  const attendanceToday = await Attendance.findOne({ user: req.user._id, date: todayStr() });
  const activePlan = await TourPlan.findOne({ user: req.user._id, status: "Approved" })
    .populate("entries.contact", "name type specialty clinicName")
    .sort({ createdAt: -1 });

  res.json({ visitsThisMonth, pendingExpenses, attendanceToday, activePlan });
});

// Manager dashboard summary
router.get("/manager", allowRoles("Manager"), async (req, res) => {
  const team = await User.find({ manager: req.user._id, isActive: true });
  const teamIds = team.map((t) => t._id);

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const totalVisits = await CallLog.countDocuments({ user: { $in: teamIds }, visitDate: { $gte: startOfMonth }, verification: { $ne: "Rejected" } });
  const pendingPlans = await TourPlan.countDocuments({ user: { $in: teamIds }, status: "Pending" });
  const pendingExpenses = await Expense.countDocuments({ user: { $in: teamIds }, status: "Pending" });

  const todayAttendance = await Attendance.find({ user: { $in: teamIds }, date: todayStr() });
  const punchedInToday = todayAttendance.filter((a) => a.punchIn).length;

  res.json({
    teamSize: team.length,
    totalVisitsThisMonth: totalVisits,
    pendingPlans,
    pendingExpenses,
    punchedInToday,
  });
});

// Admin dashboard summary
router.get("/admin", allowRoles("Admin"), async (req, res) => {
  const totalUsers = await User.countDocuments({ isActive: true });
  const totalMRs = await User.countDocuments({ role: "MR", isActive: true });
  const totalManagers = await User.countDocuments({ role: "Manager", isActive: true });
  const totalContacts = await Doctor.countDocuments();

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  const totalVisitsThisMonth = await CallLog.countDocuments({ visitDate: { $gte: startOfMonth }, verification: { $ne: "Rejected" } });

  res.json({ totalUsers, totalMRs, totalManagers, totalContacts, totalVisitsThisMonth });
});

// Analytics for Manager (own team) and Admin (everyone): sales, trends, expenses
router.get("/analytics", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    let ids;
    if (req.user.role === "Manager") ids = (await User.find({ manager: req.user._id }).select("_id")).map((u) => u._id);
    else ids = (await User.find({ role: "MR" }).select("_id")).map((u) => u._id);

    const now = new Date();
    const weeksFrom = new Date(now); weeksFrom.setDate(weeksFrom.getDate() - 7 * 8); weeksFrom.setHours(0, 0, 0, 0);
    const monthsFrom = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const logs = await CallLog.find({ user: { $in: ids }, visitDate: { $gte: monthsFrom }, verification: { $ne: "Rejected" } })
      .select("visitDate productsSold contact user")
      .populate("productsSold.product", "name")
      .populate("contact", "territory");

    const byProduct = new Map();
    const byTerritory = new Map();
    const weekly = Array.from({ length: 8 }, (_, i) => {
      const start = new Date(weeksFrom); start.setDate(start.getDate() + i * 7);
      return { start, label: `${start.getDate()}/${start.getMonth() + 1}`, visits: 0 };
    });
    for (const l of logs) {
      const units = (l.productsSold || []).reduce((a, p) => a + (Number(p.quantity) || 0), 0);
      const terr = l.contact?.territory || "Unassigned";
      byTerritory.set(terr, (byTerritory.get(terr) || 0) + units);
      for (const p of l.productsSold || []) {
        const name = p.product?.name || "Unknown";
        byProduct.set(name, (byProduct.get(name) || 0) + (Number(p.quantity) || 0));
      }
      if (l.visitDate >= weeksFrom) {
        const idx = Math.min(7, Math.floor((l.visitDate - weeksFrom) / (7 * 86400000)));
        weekly[idx].visits += 1;
      }
    }
    const expenses = await Expense.find({ user: { $in: ids }, date: { $gte: monthsFrom }, status: { $ne: "Rejected" } }).select("date amount");
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleString("en", { month: "short" }), amount: 0 };
    });
    for (const e of expenses) {
      const d = new Date(e.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const m = months.find((x) => x.key === key);
      if (m) m.amount += Number(e.amount) || 0;
    }
    const sortDesc = (map) => [...map.entries()].map(([name, units]) => ({ name, units })).sort((a, b) => b.units - a.units).slice(0, 8);
    res.json({
      unitsByProduct: sortDesc(byProduct),
      unitsByTerritory: sortDesc(byTerritory),
      visitsPerWeek: weekly.map(({ label, visits }) => ({ label, visits })),
      expensesPerMonth: months.map(({ label, amount }) => ({ label, amount })),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

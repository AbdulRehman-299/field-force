import express from "express";
import LeaveRequest from "../models/LeaveRequest.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { getSettings } from "../utils/settings.js";
import { inclusiveDays } from "../utils/dates.js";
import { notify } from "../utils/notify.js";
import { audit } from "../utils/audit.js";

const router = express.Router();
router.use(protect);

router.get("/", async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === "MR") filter.user = req.user._id;
    if (req.user.role === "Manager") {
      const team = await User.find({ manager: req.user._id }).select("_id");
      filter.user = { $in: team.map((t) => t._id) };
    }
    const leaves = await LeaveRequest.find(filter).populate("user", "name employeeCode").sort({ createdAt: -1 });
    res.json(leaves);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

async function usedDays(userId) {
  const year = new Date().getFullYear();
  const approved = await LeaveRequest.find({ user: userId, status: "Approved", fromDate: { $gte: new Date(year, 0, 1), $lt: new Date(year + 1, 0, 1) } });
  return approved.reduce((a, l) => a + inclusiveDays(l.fromDate, l.toDate), 0);
}

router.get("/balance", allowRoles("MR"), async (req, res) => {
  try {
    const settings = await getSettings();
    const used = await usedDays(req.user._id);
    res.json({ quota: settings.leaveQuotaPerYear, used, remaining: Math.max(0, settings.leaveQuotaPerYear - used) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/", allowRoles("MR"), async (req, res) => {
  try {
    const { fromDate, toDate, reason } = req.body;
    if (!fromDate || !toDate || new Date(toDate) < new Date(fromDate)) {
      return res.status(400).json({ message: "Choose a valid date range." });
    }
    const settings = await getSettings();
    const used = await usedDays(req.user._id);
    const requested = inclusiveDays(fromDate, toDate);
    if (settings.leaveQuotaPerYear > 0 && used + requested > settings.leaveQuotaPerYear) {
      return res.status(400).json({ message: `Not enough leave balance. You have ${Math.max(0, settings.leaveQuotaPerYear - used)} day(s) left this year.` });
    }
    const leave = await LeaveRequest.create({ fromDate, toDate, reason, user: req.user._id });
    if (req.user.manager) {
      await notify(req.user.manager, { title: "New leave request", text: `${req.user.name}: ${requested} day(s)`, link: "/manager/approvals", type: "leave" });
    }
    res.status(201).json(leave);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch("/:id/decision", allowRoles("Manager"), async (req, res) => {
  try {
    const { status, comment } = req.body;
    const leave = await LeaveRequest.findById(req.params.id).populate("user");
    if (!leave) return res.status(404).json({ message: "Not found" });
    if (String(leave.user.manager) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not your team member's request" });
    }
    leave.status = status;
    leave.managerComment = comment || "";
    await leave.save();
    await notify(leave.user._id, { title: `Leave ${String(status).toLowerCase()}`, text: comment || "", link: "/mr/attendance", type: "leave" });
    await audit(req, `Leave ${status}`, "LeaveRequest", leave._id, leave.user.name);
    res.json(leave);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

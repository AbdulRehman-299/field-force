import express from "express";
import Target from "../models/Target.js";
import User from "../models/User.js";
import CallLog from "../models/CallLog.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { currentMonth } from "../utils/dates.js";
import { audit } from "../utils/audit.js";

const router = express.Router();
router.use(protect);

function monthRange(month) {
  const [y, m] = month.split("-").map(Number);
  return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1) };
}

export async function achievedFor(userIds, month) {
  const { from, to } = monthRange(month);
  const logs = await CallLog.find({ user: { $in: userIds }, visitDate: { $gte: from, $lt: to }, verification: { $ne: "Rejected" } }).select("user productsSold");
  const map = new Map();
  for (const l of logs) {
    const k = String(l.user);
    const cur = map.get(k) || { visits: 0, units: 0 };
    cur.visits += 1;
    cur.units += (l.productsSold || []).reduce((a, p) => a + (Number(p.quantity) || 0), 0);
    map.set(k, cur);
  }
  return map;
}

// MR: own target for a month. Manager: team. Admin: all MRs.
router.get("/", async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : currentMonth();
    let users;
    if (req.user.role === "MR") users = [req.user];
    else if (req.user.role === "Manager") users = await User.find({ manager: req.user._id, isActive: true }).select("name employeeCode territory");
    else users = await User.find({ role: "MR", isActive: true }).select("name employeeCode territory");
    const ids = users.map((u) => u._id);
    const [targets, achieved] = await Promise.all([Target.find({ user: { $in: ids }, month }), achievedFor(ids, month)]);
    const rows = users.map((u) => {
      const t = targets.find((x) => String(x.user) === String(u._id));
      const a = achieved.get(String(u._id)) || { visits: 0, units: 0 };
      return {
        user: { _id: u._id, name: u.name, employeeCode: u.employeeCode, territory: u.territory },
        targetVisits: t?.visits || 0,
        targetUnits: t?.units || 0,
        achievedVisits: a.visits,
        achievedUnits: a.units,
      };
    });
    res.json({ month, rows });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put("/", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    const { user, month, visits, units } = req.body;
    if (!user || !/^\d{4}-\d{2}$/.test(month || "")) return res.status(400).json({ message: "User and month are required." });
    const mr = await User.findById(user);
    if (!mr || mr.role !== "MR") return res.status(404).json({ message: "Medical representative not found." });
    if (req.user.role === "Manager" && String(mr.manager) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not your team member." });
    }
    const v = Math.max(0, Number(visits) || 0);
    const u = Math.max(0, Number(units) || 0);
    const t = await Target.findOneAndUpdate({ user, month }, { visits: v, units: u }, { upsert: true, new: true, setDefaultsOnInsert: true });
    await audit(req, "Set target", "Target", t._id, `${mr.name} ${month}: ${v} visits, ${u} units`);
    res.json(t);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

import express from "express";
import User from "../models/User.js";
import Expense from "../models/Expense.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { currentMonth } from "../utils/dates.js";
import { loadSold, loadTargets, loadProducts, mrRows, pct } from "../utils/sales.js";

const router = express.Router();
router.use(protect);

const okMonth = (m) => (/^\d{4}-\d{2}$/.test(m || "") ? m : currentMonth());

// One MR: every product with price, target packs, sold packs, remaining packs and values.
router.get("/mr", async (req, res) => {
  try {
    const month = okMonth(req.query.month);
    let target = req.user;
    if (req.user.role !== "MR" && req.query.user) {
      target = await User.findById(req.query.user).select("name employeeCode territory manager role");
      if (!target) return res.status(404).json({ message: "User not found" });
      if (req.user.role === "Manager" && String(target.manager) !== String(req.user._id)) return res.status(403).json({ message: "Forbidden" });
    } else if (req.user.role !== "MR") {
      return res.status(400).json({ message: "Choose a representative." });
    }
    const products = await loadProducts();
    const [{ sold, visits }, targets] = await Promise.all([loadSold([target._id], month), loadTargets([target._id], month)]);
    const { rows, totals } = mrRows({ userId: String(target._id), products, sold, targets: targets.map });
    res.json({
      month,
      user: { _id: target._id, name: target.name, employeeCode: target.employeeCode, territory: target.territory },
      rows,
      totals: { ...totals, visits: visits.get(String(target._id)) || 0, targetVisits: targets.visits.get(String(target._id)) || 0 },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Manager (own team) / Admin (all MRs): sales by MR, by product and by territory, all in packs and Rs.
router.get("/overview", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    const month = okMonth(req.query.month);
    const filter = req.user.role === "Manager" ? { manager: req.user._id, role: "MR", isActive: true } : { role: "MR", isActive: true };
    const users = await User.find(filter).select("name employeeCode territory").sort({ name: 1 });
    const ids = users.map((u) => u._id);
    const products = await loadProducts();
    const priceOf = new Map(products.map((p) => [String(p._id), p.price || 0]));
    const [{ sold, terr, visits }, targets] = await Promise.all([loadSold(ids, month), loadTargets(ids, month)]);

    const byMr = users.map((u) => {
      const { totals } = mrRows({ userId: String(u._id), products, sold, targets: targets.map });
      return {
        user: { _id: u._id, name: u.name, employeeCode: u.employeeCode, territory: u.territory },
        soldValue: totals.soldValue,
        targetValue: totals.targetValue,
        soldUnits: totals.soldUnits,
        targetUnits: totals.targetUnits,
        percent: totals.percent,
        visits: visits.get(String(u._id)) || 0,
        targetVisits: targets.visits.get(String(u._id)) || 0,
      };
    });

    const byProduct = products.map((p) => {
      const mrs = users.map((u) => {
        const units = sold.get(`${u._id}|${p._id}`) || 0;
        const targetUnits = targets.map.get(`${u._id}|${p._id}`) || 0;
        return { user: { _id: u._id, name: u.name }, units, value: units * (p.price || 0), targetUnits, targetValue: targetUnits * (p.price || 0) };
      });
      const units = mrs.reduce((a, m) => a + m.units, 0);
      const targetUnits = mrs.reduce((a, m) => a + m.targetUnits, 0);
      return {
        product: { _id: p._id, name: p.name, category: p.category, price: p.price || 0, imageUrl: p.imageUrl || "" },
        units,
        value: units * (p.price || 0),
        targetUnits,
        targetValue: targetUnits * (p.price || 0),
        percent: pct(units, targetUnits),
        byMr: mrs.filter((m) => m.units > 0 || m.targetUnits > 0),
      };
    });

    const territories = new Map();
    for (const [key, units] of terr.entries()) {
      const [territory, uid, pid] = key.split("|");
      const t = territories.get(territory) || { territory, units: 0, value: 0, byMr: new Map() };
      const v = units * (priceOf.get(pid) || 0);
      t.units += units;
      t.value += v;
      const m = t.byMr.get(uid) || { user: users.find((u) => String(u._id) === uid)?.name || "", units: 0, value: 0 };
      m.units += units;
      m.value += v;
      t.byMr.set(uid, m);
      territories.set(territory, t);
    }
    const byTerritory = [...territories.values()]
      .map((t) => ({ territory: t.territory, units: t.units, value: t.value, byMr: [...t.byMr.values()].sort((a, b) => b.value - a.value) }))
      .sort((a, b) => b.value - a.value);

    // Expenses per month (last 6) as plain numbers
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const expenses = await Expense.find({ user: { $in: ids }, date: { $gte: from }, status: { $ne: "Rejected" } }).select("date amount");
    const expensesByMonth = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleString("en", { month: "long", year: "numeric" }), amount: 0 };
    });
    for (const e of expenses) {
      const d = new Date(e.date);
      const m = expensesByMonth.find((x) => x.key === `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
      if (m) m.amount += Number(e.amount) || 0;
    }

    const soldValue = byMr.reduce((a, m) => a + m.soldValue, 0);
    const targetValue = byMr.reduce((a, m) => a + m.targetValue, 0);
    res.json({
      month,
      totals: {
        soldValue,
        targetValue,
        remainingValue: Math.max(0, targetValue - soldValue),
        soldUnits: byMr.reduce((a, m) => a + m.soldUnits, 0),
        targetUnits: byMr.reduce((a, m) => a + m.targetUnits, 0),
        percent: pct(soldValue, targetValue),
        visits: byMr.reduce((a, m) => a + m.visits, 0),
      },
      byMr,
      byProduct,
      byTerritory,
      expensesByMonth,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

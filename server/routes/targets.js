import express from "express";
import Target from "../models/Target.js";
import User from "../models/User.js";
import Product from "../models/Product.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { currentMonth } from "../utils/dates.js";
import { audit } from "../utils/audit.js";
import { notify } from "../utils/notify.js";
import { loadSold, loadProducts, loadTargets, mrRows } from "../utils/sales.js";

const router = express.Router();
router.use(protect);

// MR: own targets. Manager: team. Admin: all MRs. Every row carries per-product packs and Rs. totals.
router.get("/", async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : currentMonth();
    let users;
    if (req.user.role === "MR") users = [req.user];
    else if (req.user.role === "Manager") users = await User.find({ manager: req.user._id, role: "MR", isActive: true }).select("name employeeCode territory").sort({ name: 1 });
    else users = await User.find({ role: "MR", isActive: true }).select("name employeeCode territory").sort({ name: 1 });
    const ids = users.map((u) => u._id);
    const products = await loadProducts();
    const [{ sold, visits }, targets] = await Promise.all([loadSold(ids, month), loadTargets(ids, month)]);
    const rows = users.map((u) => {
      const { rows: pr, totals } = mrRows({ userId: String(u._id), products, sold, targets: targets.map });
      return {
        user: { _id: u._id, name: u.name, employeeCode: u.employeeCode, territory: u.territory },
        targetVisits: targets.visits.get(String(u._id)) || 0,
        achievedVisits: visits.get(String(u._id)) || 0,
        targetUnits: totals.targetUnits,
        achievedUnits: totals.soldUnits,
        targetValue: totals.targetValue,
        achievedValue: totals.soldValue,
        percent: totals.percent,
        products: pr.map((r) => ({ product: r.product, quantity: r.targetQty, sold: r.soldQty })),
      };
    });
    res.json({ month, rows });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Set one MR's monthly targets: packs per product (and optionally a visit target).
router.put("/", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    const { user, month } = req.body;
    if (!user || !/^\d{4}-\d{2}$/.test(month || "")) return res.status(400).json({ message: "User and month are required." });
    const mr = await User.findById(user);
    if (!mr || mr.role !== "MR") return res.status(404).json({ message: "Medical representative not found." });
    if (req.user.role === "Manager" && String(mr.manager) !== String(req.user._id)) return res.status(403).json({ message: "Not your team member." });

    const list = Array.isArray(req.body.products) ? req.body.products : [];
    const valid = new Set((await Product.find().select("_id")).map((p) => String(p._id)));
    const products = list
      .filter((p) => p && valid.has(String(p.product)))
      .map((p) => ({ product: p.product, quantity: Math.max(0, Math.floor(Number(p.quantity) || 0)) }));
    const units = products.reduce((a, p) => a + p.quantity, 0);
    const update = { products, units };
    if (req.body.visits !== undefined && req.body.visits !== "") update.visits = Math.max(0, Math.floor(Number(req.body.visits) || 0));
    const t = await Target.findOneAndUpdate({ user, month }, update, { upsert: true, new: true, setDefaultsOnInsert: true });
    await audit(req, "Set targets", "Target", t._id, `${mr.name} ${month}: ${units} packs across ${products.filter((p) => p.quantity > 0).length} product(s)`);
    await notify(mr._id, { title: "Your monthly targets were updated", text: `${month}: ${units} packs`, link: "/mr/targets", type: "target" });
    res.json(t);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

import express from "express";
import SampleStock from "../models/SampleStock.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { audit } from "../utils/audit.js";
import { notify } from "../utils/notify.js";
import { mergeStockRows } from "../utils/sampleStock.js";

const router = express.Router();
router.use(protect);

router.get("/mine", allowRoles("MR"), async (req, res) => {
  try {
    res.json(mergeStockRows(await SampleStock.find({ user: req.user._id }).populate("product", "name category imageUrl")));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    let ids;
    if (req.user.role === "Manager") ids = (await User.find({ manager: req.user._id }).select("_id")).map((u) => u._id);
    else ids = (await User.find({ role: "MR" }).select("_id")).map((u) => u._id);
    res.json(mergeStockRows(await SampleStock.find({ user: { $in: ids } }).populate("product", "name category imageUrl").populate("user", "name employeeCode")));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Set the quantity an MR holds for one product.
router.put("/", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    const { user, product, quantity } = req.body;
    const q = Number(quantity);
    if (!user || !product || !Number.isFinite(q) || q < 0) return res.status(400).json({ message: "User, product and a valid quantity are required." });
    const mr = await User.findById(user);
    if (!mr || mr.role !== "MR") return res.status(404).json({ message: "Medical representative not found." });
    if (req.user.role === "Manager" && String(mr.manager) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not your team member." });
    }
    const s = await SampleStock.findOneAndUpdate({ user, product }, { quantity: Math.floor(q) }, { upsert: true, new: true, setDefaultsOnInsert: true });
    await SampleStock.deleteMany({ user, product, _id: { $ne: s._id } });
    await audit(req, "Set sample stock", "SampleStock", s._id, `${mr.name}: ${Math.floor(q)} units`);
    res.json(s);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Allocate several products to one MR in one go: items = [{ product, quantity }] (quantity is the new total held).
router.put("/bulk", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    const { user, items } = req.body;
    const mr = await User.findById(user);
    if (!mr || mr.role !== "MR") return res.status(404).json({ message: "Medical representative not found." });
    if (req.user.role === "Manager" && String(mr.manager) !== String(req.user._id)) return res.status(403).json({ message: "Not your team member." });
    const clean = (Array.isArray(items) ? items : []).filter((i) => i.product && Number.isFinite(Number(i.quantity)) && Number(i.quantity) >= 0);
    for (const i of clean) {
      const s = await SampleStock.findOneAndUpdate({ user, product: i.product }, { quantity: Math.floor(Number(i.quantity)) }, { upsert: true, new: true, setDefaultsOnInsert: true });
      await SampleStock.deleteMany({ user, product: i.product, _id: { $ne: s._id } });
    }
    await audit(req, "Allocated samples", "SampleStock", mr._id, `${mr.name}: ${clean.length} product(s) updated`);
    await notify(mr._id, { title: "Sample stock updated", text: "Your manager updated your sample allocation.", link: "/mr/samples", type: "stock" });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

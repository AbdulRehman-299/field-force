import express from "express";
import Product from "../models/Product.js";
import CallLog from "../models/CallLog.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect);

router.get("/", async (req, res) => {
  const products = await Product.find().sort({ name: 1 });
  res.json(products);
});

router.get("/:id", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    let filter = {
      $or: [{ productsDiscussed: product._id }, { "samplesGiven.product": product._id }],
    };
    if (req.user.role === "MR") filter = { ...filter, user: req.user._id };

    const visits = await CallLog.find(filter)
      .populate("user", "name employeeCode territory")
      .populate("contact", "name type specialty territory")
      .populate("samplesGiven.product", "name")
      .sort({ visitDate: -1 });

    res.json({ product, visits });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/", allowRoles("Admin"), async (req, res) => {
  const product = await Product.create(req.body);
  res.status(201).json(product);
});

router.put("/:id", allowRoles("Admin"), async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(product);
});

router.delete("/:id", allowRoles("Admin"), async (req, res) => {
  await Product.findByIdAndDelete(req.params.id);
  res.json({ message: "Deleted" });
});

export default router;

import express from "express";
import Product from "../models/Product.js";
import CallLog from "../models/CallLog.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { audit } from "../utils/audit.js";

const cleanPrice = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};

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
      .populate("samplesGiven.product", "name imageUrl")
      .sort({ visitDate: -1 });

    res.json({ product, visits });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/", allowRoles("Admin"), async (req, res) => {
  try {
    const { name, category, description, imageUrl } = req.body;
    if (!String(name || "").trim()) return res.status(400).json({ message: "Product name is required." });
    const price = cleanPrice(req.body.price ?? 0);
    if (price === null) return res.status(400).json({ message: "Enter a valid price." });
    const product = await Product.create({ name: String(name).trim(), category, description, price, imageUrl });
    await audit(req, "Added product", "Product", product._id, `${product.name} at Rs. ${price}`);
    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Sales are stored as quantities only, so a price change here updates every sales figure everywhere.
router.put("/:id", allowRoles("Admin"), async (req, res) => {
  try {
    const before = await Product.findById(req.params.id);
    if (!before) return res.status(404).json({ message: "Product not found" });
    const update = { ...req.body };
    delete update._id;
    if (update.price !== undefined) {
      const price = cleanPrice(update.price);
      if (price === null) return res.status(400).json({ message: "Enter a valid price." });
      update.price = price;
    }
    const product = await Product.findByIdAndUpdate(req.params.id, update, { new: true });
    if (update.price !== undefined && update.price !== before.price) {
      await audit(req, "Changed product price", "Product", product._id, `${product.name}: Rs. ${before.price} to Rs. ${product.price}`);
    }
    res.json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete("/:id", allowRoles("Admin"), async (req, res) => {
  await Product.findByIdAndDelete(req.params.id);
  res.json({ message: "Deleted" });
});

export default router;

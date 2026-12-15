import express from "express";
import Doctor from "../models/Doctor.js";
import CallLog from "../models/CallLog.js";
import { currentMonth } from "../utils/dates.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect);

// list doctors/chemists - all authenticated users can read (needed for MR to log visits)
router.get("/", async (req, res) => {
  try {
    const filter = {};
    if (req.query.type) filter.type = req.query.type;
    if (req.query.territory) filter.territory = req.query.territory;
    const contacts = await Doctor.find(filter).sort({ name: 1 });
    res.json(contacts);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

const REQUIRED_VISITS = { A: 4, B: 2, C: 1 };

// MR: classified contacts in the MR's area that still need visits this month
router.get("/due", allowRoles("MR"), async (req, res) => {
  try {
    const terr = String(req.user.territory || "").split(/[,&/;]+|\band\b/i).map((s) => s.trim().toLowerCase()).filter(Boolean);
    const contacts = await Doctor.find({ classification: { $in: ["A", "B", "C"] } }).sort({ name: 1 });
    const mine = contacts.filter((c) => terr.length === 0 || terr.includes(String(c.territory || "").trim().toLowerCase()));
    const [y, m] = currentMonth().split("-").map(Number);
    const logs = await CallLog.find({ user: req.user._id, visitDate: { $gte: new Date(y, m - 1, 1), $lt: new Date(y, m, 1) }, verification: { $ne: "Rejected" } }).select("contact visitDate");
    const rows = mine.map((c) => {
      const mineLogs = logs.filter((l) => String(l.contact) === String(c._id));
      const required = REQUIRED_VISITS[c.classification];
      return { contact: c, required, done: mineLogs.length, remaining: Math.max(0, required - mineLogs.length) };
    }).filter((r) => r.remaining > 0);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get single doctor/chemist with visit history
router.get("/:id", async (req, res) => {
  try {
    const contact = await Doctor.findById(req.params.id).populate("createdBy", "name employeeCode");
    if (!contact) return res.status(404).json({ message: "Contact not found" });

    let visitFilter = { contact: contact._id };
    if (req.user.role === "MR") visitFilter.user = req.user._id;

    const visits = await CallLog.find(visitFilter)
      .populate("user", "name employeeCode territory")
      .populate("productsDiscussed", "name category imageUrl")
      .populate("samplesGiven.product", "name category imageUrl")
      .sort({ visitDate: -1 });

    res.json({ contact, visits });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin only: create
router.post("/", allowRoles("Admin"), async (req, res) => {
  try {
    const contact = await Doctor.create({ ...req.body, createdBy: req.user._id });
    res.status(201).json(contact);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin only: update
router.put("/:id", allowRoles("Admin"), async (req, res) => {
  try {
    const contact = await Doctor.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(contact);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin only: delete
router.delete("/:id", allowRoles("Admin"), async (req, res) => {
  try {
    await Doctor.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

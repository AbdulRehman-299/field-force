import express from "express";
import Expense from "../models/Expense.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { getSettings } from "../utils/settings.js";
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
    const expenses = await Expense.find(filter)
      .select("-receiptImage")
      .populate("user", "name employeeCode email territory")
      .sort({ date: -1 });
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id).populate(
      "user",
      "name employeeCode email territory manager"
    );
    if (!expense) return res.status(404).json({ message: "Expense report not found" });

    if (req.user.role === "MR" && String(expense.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    if (req.user.role === "Manager" && String(expense.user?.manager) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    res.json(expense);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/", allowRoles("MR"), async (req, res) => {
  try {
    const { date, category, description } = req.body;
    const settings = await getSettings();
    const distanceKm = req.body.distanceKm === "" || req.body.distanceKm == null ? null : Math.max(0, Number(req.body.distanceKm) || 0);
    let amount = Number(req.body.amount);
    // TA/DA: when a distance is given for travel/fuel, the amount can be derived from the company rate.
    if ((!Number.isFinite(amount) || amount <= 0) && distanceKm) amount = Math.round(distanceKm * settings.ratePerKm);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ message: "Enter a valid amount." });
    const receipt = typeof req.body.receiptImage === "string" && req.body.receiptImage.startsWith("data:image/") ? req.body.receiptImage : "";
    if (receipt.length > 9 * 1024 * 1024) return res.status(400).json({ message: "Receipt image is too large." });
    const limit = Number(settings.expenseLimits?.[category]) || 0;
    const overLimit = limit > 0 && amount > limit;
    const expense = await Expense.create({
      user: req.user._id,
      date,
      category,
      amount,
      description,
      distanceKm,
      receiptImage: receipt,
      overLimit,
      limitNote: overLimit ? `Exceeds the ${category} limit of ${limit}.` : "",
    });
    if (req.user.manager) {
      await notify(req.user.manager, {
        title: overLimit ? "Expense over limit awaiting approval" : "New expense awaiting approval",
        text: `${req.user.name}: ${category} ${amount}`,
        link: `/manager/approvals/expenses/${expense._id}`,
        type: "expense",
      });
    }
    res.status(201).json(expense);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch("/:id/decision", allowRoles("Manager"), async (req, res) => {
  try {
    const { status, comment } = req.body;
    const expense = await Expense.findById(req.params.id).populate("user");
    if (!expense) return res.status(404).json({ message: "Not found" });
    if (String(expense.user.manager) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not your team member's expense" });
    }
    expense.status = status;
    expense.managerComment = comment || "";
    await expense.save();
    await notify(expense.user._id, {
      title: `Expense ${String(status).toLowerCase()}`,
      text: comment || `${expense.category} ${expense.amount}`,
      link: "/mr/expenses",
      type: "expense",
    });
    await audit(req, `Expense ${status}`, "Expense", expense._id, `${expense.user.name}: ${expense.category} ${expense.amount}`);
    res.json(expense);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

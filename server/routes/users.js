import express from "express";
import { encryptSecret, decryptSecret } from "../utils/secret.js";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import CallLog from "../models/CallLog.js";
import Expense from "../models/Expense.js";
import Attendance from "../models/Attendance.js";
import LeaveRequest from "../models/LeaveRequest.js";
import TourPlan from "../models/TourPlan.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { validatePassword } from "../utils/password.js";
import { audit } from "../utils/audit.js";
import { notify } from "../utils/notify.js";
import { nextEmployeeCode } from "../utils/employeeCode.js";
import { sendWelcomeUserEmail, sendAdminPasswordResetEmail } from "../utils/mailer.js";

const router = express.Router();
router.use(protect);

// Admin: list all users, Manager: list own team
router.get("/", async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === "Manager") filter = { manager: req.user._id };
    if (req.user.role === "MR") filter = { _id: req.user._id };
    const users = await User.find(filter).select("-password").populate("manager", "name");
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin only: create user
router.post("/", allowRoles("Admin"), async (req, res) => {
  try {
    const { name, email, password, role, manager, territory } = req.body;
    if (!name || !email || !role) return res.status(400).json({ message: "Name, email and role are required." });
    const pwErr = validatePassword(password);
    if (pwErr) return res.status(400).json({ message: pwErr });
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(400).json({ message: "Email already in use" });

    const hashed = await bcrypt.hash(password, 10);
    const employeeCode = await nextEmployeeCode(role);
    const user = await User.create({
      name, email: email.toLowerCase(), password: hashed, passwordCipher: encryptSecret(password), role,
      manager: manager || null, territory, employeeCode,
    });
    const safe = user.toObject();
    delete safe.password;
    delete safe.passwordCipher;
    await audit(req, "Created user", "User", user._id, `${user.name} (${user.role})`);
    void sendWelcomeUserEmail({ user, password });
    res.status(201).json(safe);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin only: update user
router.put("/:id", allowRoles("Admin"), async (req, res) => {
  try {
    const update = { ...req.body };
    delete update._id;
    delete update.passwordCipher;
    const before = await User.findById(req.params.id).select("manager territory name");
    const assignedPassword = update.password ? String(update.password) : "";
    if (update.password) {
      const pwErr = validatePassword(update.password);
      if (pwErr) return res.status(400).json({ message: pwErr });
      update.passwordCipher = encryptSecret(update.password);
      update.password = await bcrypt.hash(update.password, 10);
    } else {
      delete update.password;
    }
    if (update.manager === "") update.manager = null;
    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true }).select("-password -passwordCipher");
    const changes = [];
    if (req.body.password) changes.push("password reset");
    if (before && String(before.manager || "") !== String(user.manager || "")) changes.push("manager reassigned");
    if (before && (before.territory || "") !== (user.territory || "")) changes.push(`territory: ${before.territory || "-"} to ${user.territory || "-"}`);
    await audit(req, "Updated user", "User", user._id, `${user.name}${changes.length ? " - " + changes.join(", ") : ""}`);
    if (changes.some((c) => c.includes("reassigned") || c.includes("territory"))) {
      await notify(user._id, { title: "Your assignment was updated", text: changes.join(", "), link: "/", type: "info" });
    }
    if (assignedPassword && user) {
      void sendAdminPasswordResetEmail({ user, newPassword: assignedPassword });
    }
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin only: deactivate/delete user
router.delete("/:id", allowRoles("Admin"), async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.params.id, { isActive: false });
    await audit(req, "Deactivated user", "User", req.params.id);
    res.json({ message: "User deactivated" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// list managers (for admin dropdown when creating MR)
router.get("/managers/list", allowRoles("Admin"), async (req, res) => {
  const managers = await User.find({ role: "Manager", isActive: true }).select("name _id");
  res.json(managers);
});

// Get single user details with visits, expenses, attendance, leaves, and tour plans
router.get("/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select("-password")
      .populate("manager", "name employeeCode email territory");
    if (!user) return res.status(404).json({ message: "User not found" });

    if (req.user.role === "MR" && String(user._id) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    if (
      req.user.role === "Manager" &&
      String(user._id) !== String(req.user._id) &&
      String(user.manager?._id || user.manager) !== String(req.user._id)
    ) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const [team, visits, expenses, attendance, leaves, tourPlans] = await Promise.all([
      user.role === "Manager"
        ? User.find({ manager: user._id }).select("-password").sort({ name: 1 })
        : Promise.resolve([]),
      CallLog.find({ user: user._id })
        .populate("contact", "name type specialty clinicName territory")
        .populate("productsDiscussed", "name category imageUrl")
        .populate("samplesGiven.product", "name category imageUrl")
        .sort({ visitDate: -1 }),
      Expense.find({ user: user._id }).sort({ date: -1 }),
      Attendance.find({ user: user._id }).sort({ date: -1 }),
      LeaveRequest.find({ user: user._id }).sort({ createdAt: -1 }),
      TourPlan.find({ user: user._id })
        .populate("entries.contact", "name type territory")
        .sort({ createdAt: -1 }),
    ]);

    let currentPassword = null;
    if (req.user.role === "Admin") {
      const withCipher = await User.findById(user._id).select("+passwordCipher");
      currentPassword = decryptSecret(withCipher?.passwordCipher);
    }

    res.json({ user, team, visits, expenses, attendance, leaves, tourPlans, currentPassword });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

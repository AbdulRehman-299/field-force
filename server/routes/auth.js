import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { encryptSecret } from "../utils/secret.js";
import { protect } from "../middleware/auth.js";
import { validatePassword } from "../utils/password.js";
import { rateLimit } from "../utils/security.js";
import { notify, adminIds } from "../utils/notify.js";
import { audit } from "../utils/audit.js";
import { sendForgotPasswordAdminEmail } from "../utils/mailer.js";

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, message: "Too many login attempts. Please wait a few minutes." });
const forgotLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, message: "Too many requests. Please wait a few minutes." });

const router = express.Router();

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
}

router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }
    const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordCipher");
    if (!user) return res.status(401).json({ message: "Invalid email or password" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ message: "Invalid email or password" });

    // Accounts created before this feature get their Admin-viewable copy on first login.
    if (!user.passwordCipher) {
      await User.updateOne({ _id: user._id }, { passwordCipher: encryptSecret(password) });
    }

    const token = signToken(user);
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        territory: user.territory,
        employeeCode: user.employeeCode,
        manager: user.manager,
      },
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

router.get("/me", protect, async (req, res) => {
  res.json({ user: req.user });
});

// Logged-in user changes their own password (current password required).
router.put("/change-password", protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);
    if (!user || !(await bcrypt.compare(String(currentPassword || ""), user.password))) {
      return res.status(400).json({ message: "Current password is incorrect." });
    }
    const pwErr = validatePassword(newPassword);
    if (pwErr) return res.status(400).json({ message: pwErr });
    user.password = await bcrypt.hash(newPassword, 10);
    user.passwordCipher = encryptSecret(newPassword);
    await user.save();
    await audit(req, "Changed own password", "User", user._id);
    res.json({ message: "Password updated." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Public: asks the Admin to reset a password. Always responds the same way (no account enumeration).
router.post("/forgot", forgotLimiter, async (req, res) => {
  try {
    const email = String(req.body.email || "").toLowerCase().trim();
    const user = email ? await User.findOne({ email, isActive: true }) : null;
    if (user) {
      await notify(await adminIds(), {
        title: "Password reset requested",
        text: `${user.name} (${user.email}) asked for a password reset.`,
        link: `/admin/users/${user._id}`,
        type: "security",
      });
      void sendForgotPasswordAdminEmail({ user, requestedAt: new Date() });
    }
    res.json({ message: "If this email belongs to an account, the administrator has been notified and will reset the password." });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

export default router;

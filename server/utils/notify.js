import Notification from "../models/Notification.js";
import User from "../models/User.js";

// Optional email: only used when SMTP_HOST (and friends) are set in .env and
// the `nodemailer` package is installed. Otherwise notifications stay in-app.
async function sendEmail(to, subject, text) {
  if (!process.env.SMTP_HOST || !to) return;
  try {
    const nodemailer = (await import("nodemailer")).default;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: String(process.env.SMTP_SECURE) === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text });
  } catch (err) {
    console.error("email failed:", err.message);
  }
}

// Creates an in-app notification for each user id (and emails them when configured). Never throws.
export async function notify(userIds, { title, text = "", link = "", type = "info" }) {
  try {
    const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean).map(String))];
    if (ids.length === 0) return;
    await Notification.insertMany(ids.map((user) => ({ user, title, text, link, type })));
    if (process.env.SMTP_HOST) {
      const users = await User.find({ _id: { $in: ids } }).select("email");
      users.forEach((u) => sendEmail(u.email, title, text || title));
    }
  } catch (err) {
    console.error("notify failed:", err.message);
  }
}

export async function adminIds() {
  const admins = await User.find({ role: "Admin", isActive: true }).select("_id");
  return admins.map((a) => a._id);
}

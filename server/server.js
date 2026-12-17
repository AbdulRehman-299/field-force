import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB } from "./config/db.js";

import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import contactRoutes from "./routes/contacts.js";
import productRoutes from "./routes/products.js";
import tourPlanRoutes from "./routes/tourplans.js";
import callLogRoutes from "./routes/calllogs.js";
import attendanceRoutes from "./routes/attendance.js";
import expenseRoutes from "./routes/expenses.js";
import leaveRoutes from "./routes/leaves.js";
import dashboardRoutes from "./routes/dashboard.js";
import settingsRoutes from "./routes/settings.js";
import notificationRoutes from "./routes/notifications.js";
import auditRoutes from "./routes/audit.js";
import targetRoutes from "./routes/targets.js";
import stockRoutes from "./routes/stock.js";
import salesRoutes from "./routes/sales.js";
import { ensureProductPrices, resetTodayAttendanceOnce } from "./utils/migrations.js";
import { backfillEmployeeCodes } from "./utils/employeeCode.js";
import { normalizeSampleStock } from "./utils/sampleStock.js";
import chatRoutes from "./routes/chatRoutes.js";
import aiChatRoutes from "./routes/aiChat.js";
import aiToolRoutes from "./routes/aiTools.js";
import whatsappToolRoutes from "./routes/whatsappTools.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { securityHeaders } from "./utils/security.js";
import { scheduleRetention } from "./utils/retention.js";

dotenv.config();
const app = express();

app.use(cors());
app.disable("x-powered-by");
app.use(securityHeaders);
// Large enough for receipt photos sent as base64.
app.use(express.json({ limit: "12mb" }));

app.get("/api/health", (req, res) => res.json({ ok: true }));
if (process.env.NODE_ENV !== "production") app.get("/", (req, res) => res.json({ message: "FieldForce API running" }));

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/contacts", contactRoutes);
app.use("/api/products", productRoutes);
app.use("/api/tourplans", tourPlanRoutes);
app.use("/api/calllogs", callLogRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/targets", targetRoutes);
app.use("/api/stock", stockRoutes);
app.use("/api/sales", salesRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/ai-chat", aiChatRoutes);
app.use("/api/ai-tools", aiToolRoutes);
app.use("/api/whatsapp-tools", whatsappToolRoutes);

// Production: serve the built client from the same server (see DEPLOY.md).
const clientDist = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "client", "dist");
if (process.env.NODE_ENV === "production" && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(clientDist, "index.html")));
}

// 404 handler
app.use((req, res) => res.status(404).json({ message: "Route not found" }));

// error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Server error" });
});

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, () => console.log(`FieldForce server running on port ${PORT}`));
  scheduleRetention();
  ensureProductPrices();
  normalizeSampleStock();
  resetTodayAttendanceOnce();
  backfillEmployeeCodes();
});

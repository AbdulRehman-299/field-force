import crypto from "crypto";
import express from "express";
import AiPendingAction from "../models/AiPendingAction.js";
import { protect } from "../middleware/auth.js";
import { ToolError, buildCtx, searchAll, getInventory, getDoctorInsights, getExpenses, getReport, getMonthlySummary, createTourPlan } from "../utils/aiData.js";

// Tools called by the n8n workflow. Every call needs BOTH:
//   1. header x-webhook-secret == N8N_WEBHOOK_SECRET (proves the call comes from our n8n), and
//   2. the user's own JWT as Bearer token (n8n forwards it from the webhook body).
// What a call may see is decided from the JWT, never from model-supplied parameters: `userId` / `mr` are only honoured
// when the logged-in user is allowed to view that person (Manager -> own team, Admin -> anyone, MR -> only themselves).
const router = express.Router();

function secretGate(req, res, next) {
  const expected = process.env.N8N_WEBHOOK_SECRET;
  if (!expected) return res.status(503).json({ message: "AI tools are disabled: N8N_WEBHOOK_SECRET is not set on the server." });
  const received = Buffer.from(String(req.headers["x-webhook-secret"] || ""));
  const wanted = Buffer.from(expected);
  if (received.length !== wanted.length || !crypto.timingSafeEqual(received, wanted)) {
    return res.status(401).json({ message: "Invalid or missing x-webhook-secret." });
  }
  next();
}

router.use(secretGate, protect);

const handler = (fn) => async (req, res) => {
  try {
    const result = await fn(req);
    const { data, widget } = result;
    const conversationId = String(req.query.conversationId || req.body?.conversationId || "");
    if (widget && conversationId) {
      await AiPendingAction.create({ userId: req.user._id, conversationId, type: widget.type, payload: widget.payload });
    }
    res.json({ ...data, widgetAttached: Boolean(widget && conversationId) });
  } catch (err) {
    if (err instanceof ToolError) return res.status(err.status).json({ message: err.message });
    console.error(err);
    res.status(500).json({ message: err.message });
  }
};

const ctxFor = (req) => buildCtx(req.user, { userId: req.query.userId, mr: req.query.mr });

router.get("/search", handler(async (req) => searchAll(await ctxFor(req), req.query.q)));
router.get("/inventory-insights", handler(async (req) => getInventory(await ctxFor(req), { query: req.query.query })));
router.get("/doctor-insights", handler(async (req) => getDoctorInsights(await ctxFor(req), { limit: req.query.limit, perDay: req.query.perDay, startDate: req.query.startDate })));
router.get("/expenses", handler(async (req) => getExpenses(await ctxFor(req), { month: req.query.month, year: req.query.year, includeCsv: req.query.includeCsv === "true" })));
router.get("/monthly-summary", handler(async (req) => getMonthlySummary(await ctxFor(req), { month: req.query.month, year: req.query.year })));
router.get("/export-report", handler(async (req) => getReport(await ctxFor(req), { type: req.query.type, from: req.query.from, to: req.query.to })));
router.post("/create-tour-plan", handler(async (req) => createTourPlan(req.user, { stops: req.body.stops, submit: req.body.submit === true })));

export default router;

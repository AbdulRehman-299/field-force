import express from "express";
import TourPlan from "../models/TourPlan.js";
import Doctor from "../models/Doctor.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { notify } from "../utils/notify.js";
import { audit } from "../utils/audit.js";
import { sendTourPlanSubmittedEmail, sendTourPlanApprovedEmail } from "../utils/mailer.js";

const router = express.Router();
router.use(protect);

function parseTerritories(str = "") {
  return String(str)
    .split(/[,&/;]+|\band\b/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function isContactInTerritory(userTerritory, contactTerritory) {
  const allowed = parseTerritories(userTerritory);
  if (allowed.length === 0) return true;
  const ct = String(contactTerritory || "").trim().toLowerCase();
  return allowed.includes(ct);
}

function localTodayStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function localCurrentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function parseEntryDate(val) {
  if (!val) return null;
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const [y, m, day] = val.split("-").map(Number);
    return new Date(y, m - 1, day, 0, 0, 0, 0);
  }
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return null;
  dt.setHours(0, 0, 0, 0);
  return dt;
}

async function validatePlanEntries(entries, userTerritory) {
  const today = localTodayStart();
  for (const entry of entries || []) {
    const dt = parseEntryDate(entry.date);
    if (!dt || dt < today) {
      return "Past dates are not allowed in tour plans.";
    }
  }

  const allowed = parseTerritories(userTerritory);
  if (allowed.length > 0 && entries?.length) {
    const contactIds = entries.map((e) => e.contact?._id || e.contact).filter(Boolean);
    const docs = await Doctor.find({ _id: { $in: contactIds } }).select("name territory");
    const docMap = new Map(docs.map((d) => [String(d._id), d]));
    for (const entry of entries) {
      const cid = String(entry.contact?._id || entry.contact);
      const doc = docMap.get(cid);
      if (!doc || !isContactInTerritory(userTerritory, doc.territory)) {
        return `You can only plan visits within your assigned area (${userTerritory}).`;
      }
    }
  }
  return null;
}

// MR: get own plans, Manager: get team plans, Admin: get all
router.get("/", async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === "MR") filter.user = req.user._id;
    if (req.user.role === "Manager") {
      const team = await User.find({ manager: req.user._id }).select("_id");
      filter.user = { $in: team.map((t) => t._id) };
    }
    const plans = await TourPlan.find(filter)
      .populate("user", "name employeeCode territory")
      .populate("entries.contact", "name type specialty territory")
      .sort({ createdAt: -1 });
    res.json(plans);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Single tour plan details
router.get("/:id", async (req, res) => {
  try {
    const plan = await TourPlan.findById(req.params.id)
      .populate("user", "name employeeCode email territory manager")
      .populate("entries.contact", "name type specialty clinicName territory address");
    if (!plan) return res.status(404).json({ message: "Tour plan not found" });

    if (req.user.role === "MR" && String(plan.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    if (req.user.role === "Manager" && String(plan.user?.manager) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    res.json(plan);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// MR: create draft plan
router.post("/", allowRoles("MR"), async (req, res) => {
  try {
    const { month, entries = [] } = req.body;
    if (!month || month < localCurrentMonth()) {
      return res.status(400).json({ message: "Past months are not allowed in tour plans." });
    }
    if (!entries.length) {
      return res.status(400).json({ message: "Add at least one visit to save a tour plan." });
    }
    const err = await validatePlanEntries(entries, req.user.territory);
    if (err) return res.status(400).json({ message: err });

    const plan = await TourPlan.create({
      user: req.user._id,
      month,
      entries,
      status: "Draft",
    });
    res.status(201).json(plan);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// MR: update own draft plan (add entries) or submit for approval, or mark visited on approved plan
router.put("/:id", allowRoles("MR"), async (req, res) => {
  try {
    const plan = await TourPlan.findOne({ _id: req.params.id, user: req.user._id });
    if (!plan) return res.status(404).json({ message: "Plan not found" });

    if (plan.status === "Draft") {
      const nextEntries = req.body.entries || plan.entries;
      const err = await validatePlanEntries(nextEntries, req.user.territory);
      if (err) return res.status(400).json({ message: err });
    }

    if (req.body.entries) plan.entries = req.body.entries;
    if (req.body.status === "Pending") {
      if (plan.month < localCurrentMonth()) {
        return res.status(400).json({ message: "Past months cannot be submitted." });
      }
      const err = await validatePlanEntries(plan.entries, req.user.territory);
      if (err) return res.status(400).json({ message: err });
      plan.status = "Pending";
    }
    await plan.save();
    if (req.body.status === "Pending" && req.user.manager) {
      await notify(req.user.manager, { title: "Tour plan awaiting approval", text: `${req.user.name}: ${plan.month}`, link: `/manager/approvals/plans/${plan._id}`, type: "plan" });
      void sendTourPlanSubmittedEmail({ plan, mr: req.user });
    }
    res.json(plan);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Manager: approve/reject
router.patch("/:id/decision", allowRoles("Manager"), async (req, res) => {
  try {
    const { status, comment } = req.body; // "Approved" | "Rejected"
    const plan = await TourPlan.findById(req.params.id).populate("user");
    if (!plan) return res.status(404).json({ message: "Plan not found" });
    if (String(plan.user.manager) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not your team member's plan" });
    }
    plan.status = status;
    plan.managerComment = comment || "";
    await plan.save();
    await notify(plan.user._id, { title: `Tour plan ${String(status).toLowerCase()}`, text: comment || plan.month, link: `/mr/plan/${plan._id}`, type: "plan" });
    if (status === "Approved") {
      void sendTourPlanApprovedEmail({ plan, mr: plan.user, manager: req.user });
    }
    await audit(req, `Tour plan ${status}`, "TourPlan", plan._id, `${plan.user.name} ${plan.month}`);
    res.json(plan);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export { validatePlanEntries, localCurrentMonth };
export default router;

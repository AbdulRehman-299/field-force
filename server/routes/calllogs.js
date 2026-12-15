import express from "express";
import CallLog from "../models/CallLog.js";
import Doctor from "../models/Doctor.js";
import User from "../models/User.js";
import TourPlan from "../models/TourPlan.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { VISIT_RADIUS_METERS } from "../utils/geo.js";
import { evaluateVisit } from "../utils/visitCheck.js";
import SampleStock from "../models/SampleStock.js";
import Product from "../models/Product.js";
import { notify } from "../utils/notify.js";
import { audit } from "../utils/audit.js";

function parseTerritories(str = "") {
  return String(str)
    .split(/[,&/;]+|\band\b/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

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
    const logs = await CallLog.find(filter)
      .populate("user", "name employeeCode email territory")
      .populate("contact", "name type specialty clinicName address territory latitude longitude")
      .populate("tourPlan", "month status managerComment")
      .populate("productsDiscussed", "name category imageUrl")
      .populate("samplesGiven.product", "name category imageUrl")
      .populate("productsSold.product", "name category imageUrl")
      .sort({ visitDate: -1 });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const log = await CallLog.findById(req.params.id)
      .populate("user", "name employeeCode email territory manager")
      .populate("contact", "name type specialty clinicName address territory latitude longitude")
      .populate("tourPlan", "month status managerComment")
      .populate("productsDiscussed", "name category imageUrl")
      .populate("samplesGiven.product", "name category imageUrl")
      .populate("productsSold.product", "name category imageUrl");
    if (!log) return res.status(404).json({ message: "Visit log not found" });

    if (req.user.role === "MR" && String(log.user?._id) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    if (req.user.role === "Manager" && String(log.user?.manager) !== String(req.user._id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    res.json(log);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/", allowRoles("MR"), async (req, res) => {
  try {
    const allowed = parseTerritories(req.user.territory);
    if (allowed.length > 0) {
      const contact = await Doctor.findById(req.body.contact).select("territory");
      const ct = String(contact?.territory || "").trim().toLowerCase();
      if (!contact || !allowed.includes(ct)) {
        return res.status(403).json({
          message: `You can only log visits within your assigned area (${req.user.territory}).`,
        });
      }
    }

    const contactDoc = await Doctor.findById(req.body.contact).select("name latitude longitude");
    const check = evaluateVisit({ latitude: req.body.latitude, longitude: req.body.longitude, contact: contactDoc });
    const { verification, distanceMeters, flagReason } = check;
    const hasGps = check.hasGps;
    const lat = check.lat;
    const lng = check.lng;
    // Merge duplicate products and keep whole, positive quantities only.
    const sampleMap = new Map();
    for (const x of req.body.samplesGiven || []) {
      const q = Math.floor(Number(x.quantity));
      if (x.product && q > 0) sampleMap.set(String(x.product), (sampleMap.get(String(x.product)) || 0) + q);
    }
    const samplesGiven = [...sampleMap.entries()].map(([product, quantity]) => ({ product, quantity }));

    // An MR cannot give more samples than were allocated to them (no allocation = 0 available).
    if (samplesGiven.length) {
      const stocks = await SampleStock.find({ user: req.user._id, product: { $in: samplesGiven.map((s) => s.product) } }).populate("product", "name");
      const prods = await Product.find({ _id: { $in: samplesGiven.map((s) => s.product) } }).select("name");
      for (const sg of samplesGiven) {
        const have = stocks.find((s) => String(s.product?._id || s.product) === String(sg.product))?.quantity || 0;
        if (sg.quantity > have) {
          const name = prods.find((p) => String(p._id) === String(sg.product))?.name || "this product";
          return res.status(400).json({ message: `You only have ${have} sample(s) of ${name} but entered ${sg.quantity}. Ask your manager to allocate more.` });
        }
      }
    }

    // Take the samples out of the MR's stock FIRST, one atomic step per product ("only if enough is left").
    // If any step fails, everything taken so far is put back and the visit is not saved.
    const taken = [];
    const putBack = async () => {
      for (const t of taken) await SampleStock.updateOne({ user: req.user._id, product: t.product }, { $inc: { quantity: t.quantity } });
    };
    for (const sg of samplesGiven) {
      const hit = await SampleStock.findOneAndUpdate(
        { user: req.user._id, product: sg.product, quantity: { $gte: sg.quantity } },
        { $inc: { quantity: -sg.quantity } },
        { new: true }
      );
      if (!hit) {
        await putBack();
        return res.status(400).json({ message: "Your sample stock changed while saving. Please check the quantities and submit again." });
      }
      taken.push(sg);
    }

    let log;
    try {
      log = await CallLog.create({
      user: req.user._id,
      contact: req.body.contact,
      tourPlan: req.body.tourPlan || null,
      productsDiscussed: req.body.productsDiscussed || [],
      productsSold: (req.body.productsSold || []).filter((x) => x.product && Number(x.quantity) > 0),
      samplesGiven,
      unplanned: !!req.body.unplanned,
      notes: req.body.notes || "",
      visitDate: req.body.visitDate || Date.now(),
      latitude: hasGps ? lat : null,
      longitude: hasGps ? lng : null,
      distanceMeters,
      verification,
      flagReason,
      });
    } catch (e) {
      await putBack();
      throw e;
    }

    if (verification === "Flagged" && req.user.manager) {
      await notify(req.user.manager, {
        title: "Visit flagged for review",
        text: `${req.user.name} - ${contactDoc?.name || "contact"}: ${flagReason}`,
        link: "/manager/visits",
        type: "visit",
      });
    }
    res.status(201).json(log);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Manager rejects one specific visit: it reappears as "to log" in the MR's panel.
router.put("/:id/reject", allowRoles("Manager"), async (req, res) => {
  try {
    const log = await CallLog.findById(req.params.id).populate("user", "manager");
    if (!log) return res.status(404).json({ message: "Visit log not found" });
    if (String(log.user?.manager) !== String(req.user._id)) return res.status(403).json({ message: "Forbidden" });
    if (log.verification === "Rejected") return res.status(400).json({ message: "This visit is already rejected." });

    log.verification = "Rejected";
    log.rejectReason = String(req.body.reason || "").trim();
    log.rejectedAt = new Date();
    await log.save();
    // The MR will log this visit again, so the samples of the rejected log go back to their stock.
    for (const sg of log.samplesGiven || []) {
      if (sg.product && sg.quantity > 0) {
        await SampleStock.updateOne({ user: log.user._id, product: sg.product }, { $inc: { quantity: sg.quantity } }, { upsert: true });
      }
    }
    await notify(log.user._id, { title: "Visit rejected", text: log.rejectReason || "Please log this visit again.", link: "/mr", type: "visit" });
    await audit(req, "Rejected visit", "CallLog", log._id, log.rejectReason);

    // Re-open the matching planned entry so the MR can log the visit again.
    const plan = log.tourPlan
      ? await TourPlan.findById(log.tourPlan)
      : await TourPlan.findOne({ user: log.user._id, "entries.contact": log.contact, status: "Approved" });
    if (plan) {
      const entry = plan.entries.find((e) => String(e.contact) === String(log.contact) && e.visited);
      if (entry) {
        entry.visited = false;
        await plan.save();
      }
    }
    res.json(log);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

async function managedLog(req, res) {
  const log = await CallLog.findById(req.params.id).populate("user", "name manager");
  if (!log) { res.status(404).json({ message: "Visit log not found" }); return null; }
  if (req.user.role === "Manager" && String(log.user?.manager) !== String(req.user._id)) {
    res.status(403).json({ message: "Forbidden" });
    return null;
  }
  return log;
}

// Manager/Admin: add a feedback comment on a visit
router.post("/:id/comment", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    const text = String(req.body.text || "").trim();
    if (!text) return res.status(400).json({ message: "Write a comment first." });
    const log = await managedLog(req, res);
    if (!log) return;
    log.comments.push({ by: req.user._id, byName: req.user.name, text });
    await log.save();
    await notify(log.user._id, { title: "New comment on your visit", text, link: `/mr/visits/${log._id}`, type: "visit" });
    res.json(log);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Manager/Admin: mark / unmark as a joint visit (field coaching with the manager)
router.put("/:id/joint", allowRoles("Manager", "Admin"), async (req, res) => {
  try {
    const log = await managedLog(req, res);
    if (!log) return;
    log.jointVisit = !!req.body.jointVisit;
    await log.save();
    res.json(log);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

import express from "express";
import { protect, allowRoles } from "../middleware/auth.js";
import { getSettings } from "../utils/settings.js";
import { audit } from "../utils/audit.js";

const router = express.Router();
router.use(protect);

router.get("/", async (req, res) => {
  try {
    res.json(await getSettings());
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put("/", allowRoles("Admin"), async (req, res) => {
  try {
    const s = await getSettings();
    const b = req.body || {};
    const num = (v, d) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? d : Number(v));
    if (b.officeName !== undefined) s.officeName = String(b.officeName).trim() || "Head Office";
    s.officeLatitude = num(b.officeLatitude, s.officeLatitude);
    s.officeLongitude = num(b.officeLongitude, s.officeLongitude);
    s.punchInRadiusMeters = Math.max(10, num(b.punchInRadiusMeters, s.punchInRadiusMeters));
    if (b.enforcePunchIn !== undefined) s.enforcePunchIn = !!b.enforcePunchIn;
    if (b.lateAfter && /^\d{1,2}:\d{2}$/.test(b.lateAfter)) s.lateAfter = b.lateAfter;
    s.leaveQuotaPerYear = Math.max(0, num(b.leaveQuotaPerYear, s.leaveQuotaPerYear));
    s.ratePerKm = Math.max(0, num(b.ratePerKm, s.ratePerKm));
    if (Array.isArray(b.weekendDays)) s.weekendDays = b.weekendDays.map(Number).filter((n) => n >= 0 && n <= 6);
    if (Array.isArray(b.holidays)) {
      s.holidays = b.holidays
        .filter((h) => h && /^\d{4}-\d{2}-\d{2}$/.test(h.date))
        .map((h) => ({ date: h.date, name: String(h.name || "").trim() }));
    }
    if (b.expenseLimits) {
      for (const k of ["Travel", "Fuel", "Food", "Other"]) {
        s.expenseLimits[k] = Math.max(0, num(b.expenseLimits[k], s.expenseLimits[k] || 0));
      }
    }
    await s.save();
    await audit(req, "Updated settings", "Settings", s._id, "Office, attendance, leave or expense rules changed");
    res.json(s);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

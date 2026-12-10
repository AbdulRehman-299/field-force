import express from "express";
import Doctor from "../models/Doctor.js";
import CallLog from "../models/CallLog.js";
import Product from "../models/Product.js";
import TourPlan from "../models/TourPlan.js";
import Expense from "../models/Expense.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { getSettings } from "../utils/settings.js";
import { ymd } from "../utils/dates.js";

// Read-only tools called by the n8n workflow with the requesting user's own JWT,
// so every query below is scoped to what that user is allowed to see.
const router = express.Router();
router.use(protect);

const DAY_MS = 86400000;
const MAX_REPORT_DAYS = 366;
const MAX_REPORT_ROWS = 20000;
const SLOTS = ["09:00 - 10:00", "10:00 - 11:00", "11:00 - 12:00", "12:00 - 13:00", "14:00 - 15:00", "15:00 - 16:00", "16:00 - 17:00", "17:00 - 18:00"];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

function parseTerritories(str = "") {
  return String(str)
    .split(/[,&/;]+|\band\b/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function territoryFilter(list) {
  if (!list) return {};
  return { territory: { $in: list.map((t) => new RegExp(`^\\s*${escapeRegex(t)}\\s*$`, "i")) } };
}

/** User ids whose records the requester may see (null = everyone). */
async function visibleUserIds(user) {
  if (user.role === "Admin") return null;
  if (user.role === "MR") return [user._id];
  const team = await User.find({ manager: user._id }).select("_id");
  return team.map((t) => t._id);
}

/** Contact territories the requester may see (null = every territory). */
async function visibleTerritories(user) {
  if (user.role === "Admin") return null;
  if (user.role === "MR") {
    const own = parseTerritories(user.territory);
    return own.length ? own : null;
  }
  const team = await User.find({ manager: user._id }).select("territory");
  if (team.length === 0) return [];
  const all = [...new Set(team.flatMap((t) => parseTerritories(t.territory)))];
  return all.length ? all : null;
}

function dayStart(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

// ---------------------------------------------------------------- search
router.get("/search", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 100);
    if (q.length < 2) return res.status(400).json({ message: "Search text must be at least 2 characters" });
    const rx = new RegExp(escapeRegex(q), "i");

    const [userIds, territories] = await Promise.all([visibleUserIds(req.user), visibleTerritories(req.user)]);
    const userScope = userIds ? { user: { $in: userIds } } : {};
    const contactFields = [{ name: rx }, { specialty: rx }, { clinicName: rx }, { territory: rx }, { address: rx }];

    const [contacts, anyContactIds, products, people] = await Promise.all([
      Doctor.find({ ...territoryFilter(territories), $or: contactFields }).sort({ name: 1 }).limit(10).lean(),
      Doctor.find({ $or: contactFields }).select("_id").limit(100).lean(),
      Product.find({ $or: [{ name: rx }, { category: rx }, { description: rx }] }).sort({ name: 1 }).limit(50).lean(),
      User.find({ name: rx, ...(userIds ? { _id: { $in: userIds } } : {}) }).select("_id").limit(50).lean(),
    ]);

    const contactIds = anyContactIds.map((c) => c._id);
    const productIds = products.map((p) => p._id);
    const peopleIds = people.map((p) => p._id);

    const [visits, tourPlans] = await Promise.all([
      CallLog.find({
        ...userScope,
        $or: [{ notes: rx }, { contact: { $in: contactIds } }, { productsDiscussed: { $in: productIds } }, { user: { $in: peopleIds } }],
      })
        .sort({ visitDate: -1 })
        .limit(10)
        .populate("user", "name employeeCode")
        .populate("contact", "name type territory")
        .populate("productsDiscussed", "name")
        .lean(),
      TourPlan.find({
        ...userScope,
        $or: [{ month: rx }, { status: rx }, { user: { $in: peopleIds } }, { "entries.contact": { $in: contactIds } }],
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .populate("user", "name employeeCode")
        .populate("entries.contact", "name type")
        .lean(),
    ]);

    res.json({
      query: q,
      scope: req.user.role,
      contacts: contacts.map((c) => ({
        id: c._id,
        name: c.name,
        type: c.type,
        specialty: c.specialty,
        clinicName: c.clinicName,
        territory: c.territory,
        classification: c.classification,
      })),
      visits: visits.map((v) => ({
        id: v._id,
        date: ymd(v.visitDate),
        representative: v.user?.name || "",
        contact: v.contact?.name || "",
        contactType: v.contact?.type || "",
        territory: v.contact?.territory || "",
        products: (v.productsDiscussed || []).map((p) => p.name),
        verification: v.verification || "Verified",
        notes: v.notes || "",
      })),
      products: products.slice(0, 10).map((p) => ({ id: p._id, name: p.name, category: p.category, description: p.description })),
      tourPlans: tourPlans.map((t) => ({
        id: t._id,
        month: t.month,
        status: t.status,
        representative: t.user?.name || "",
        stops: (t.entries || []).length,
        contacts: (t.entries || []).slice(0, 8).map((e) => ({ name: e.contact?.name || "", date: ymd(e.date), visited: Boolean(e.visited) })),
      })),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ------------------------------------------------------- overdue-visits
router.get("/overdue-visits", allowRoles("MR"), async (req, res) => {
  try {
    const limit = clamp(parseInt(req.query.limit, 10) || 8, 1, 20);
    const perDay = clamp(parseInt(req.query.perDay, 10) || 4, 1, SLOTS.length);
    const today = dayStart(new Date());

    const territories = parseTerritories(req.user.territory);
    const [contacts, lastVisits, openPlans, settings] = await Promise.all([
      Doctor.find(territoryFilter(territories.length ? territories : null)).lean(),
      CallLog.aggregate([
        { $match: { user: req.user._id, verification: { $ne: "Rejected" } } },
        { $group: { _id: "$contact", lastVisit: { $max: "$visitDate" } } },
      ]),
      TourPlan.find({ user: req.user._id, status: { $in: ["Draft", "Pending", "Approved"] } }).select("entries").lean(),
      getSettings(),
    ]);

    const lastByContact = new Map(lastVisits.map((l) => [String(l._id), l.lastVisit]));
    const alreadyPlanned = new Set();
    openPlans.forEach((plan) =>
      (plan.entries || []).forEach((e) => {
        if (!e.visited && dayStart(e.date) >= today) alreadyPlanned.add(String(e.contact));
      })
    );

    const rank = { A: 0, B: 1, C: 2 };
    const rows = contacts
      .filter((c) => !alreadyPlanned.has(String(c._id)))
      .map((c) => {
        const last = lastByContact.get(String(c._id)) || null;
        return {
          contact: c,
          lastVisit: last,
          daysSince: last ? Math.max(0, Math.floor((today - dayStart(last)) / DAY_MS)) : null,
        };
      })
      .sort((a, b) => {
        const aNever = a.daysSince === null;
        const bNever = b.daysSince === null;
        if (aNever !== bNever) return aNever ? -1 : 1;
        if (!aNever && a.daysSince !== b.daysSince) return b.daysSince - a.daysSince;
        const ar = rank[a.contact.classification] ?? 3;
        const br = rank[b.contact.classification] ?? 3;
        return ar - br || a.contact.name.localeCompare(b.contact.name);
      });

    const picked = rows.slice(0, limit);

    const weekend = new Set(settings.weekendDays || [0]);
    const holidays = new Set((settings.holidays || []).map((h) => h.date));
    const workingDays = [];
    const cursor = new Date(today);
    while (workingDays.length < Math.ceil(limit / perDay)) {
      cursor.setDate(cursor.getDate() + 1);
      if (!weekend.has(cursor.getDay()) && !holidays.has(ymd(cursor))) workingDays.push(ymd(cursor));
    }

    const stops = picked.map((r, i) => ({
      contactId: r.contact._id,
      contactName: r.contact.name,
      contactType: r.contact.type,
      specialty: r.contact.specialty,
      clinicName: r.contact.clinicName,
      territory: r.contact.territory,
      classification: r.contact.classification,
      lastVisitDate: r.lastVisit ? ymd(r.lastVisit) : null,
      daysSinceLastVisit: r.daysSince,
      neverVisited: r.daysSince === null,
      date: workingDays[Math.floor(i / perDay)],
      timeSlot: SLOTS[i % perDay],
      purpose: r.daysSince === null ? "First introductory visit" : `Follow-up visit (last seen ${r.daysSince === 0 ? "today" : r.daysSince === 1 ? "1 day ago" : `${r.daysSince} days ago`})`,
      notes: "",
    }));

    res.json({
      mr: { name: req.user.name, territory: req.user.territory || "" },
      today: ymd(today),
      summary: {
        contactsConsidered: rows.length,
        neverVisited: rows.filter((r) => r.daysSince === null).length,
        alreadyPlannedSkipped: alreadyPlanned.size,
      },
      contacts: stops,
      card: {
        type: "tour_plan_draft",
        payload: { title: "Suggested tour plan", stops },
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// -------------------------------------------------------- export-report
const REPORT_TYPES = ["visits", "expenses", "sales"];

function parseDay(value, fallback) {
  const v = value || fallback;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

function csvCell(v) {
  if (typeof v === "number") return String(v);
  let s = String(v ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(headers, rows) {
  return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n");
}

const fmtTime = (d) => new Date(d).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
const top = (map, n = 5) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
const bump = (map, key, by = 1) => map.set(key, (map.get(key) || 0) + by);
const rs = (n) => `Rs. ${Math.round(n).toLocaleString("en-US")}`;

async function buildVisitsReport(start, end) {
  const logs = await CallLog.find({ visitDate: { $gte: start, $lt: end } })
    .sort({ visitDate: -1 })
    .limit(MAX_REPORT_ROWS)
    .populate("user", "name employeeCode territory")
    .populate("contact", "name type specialty territory")
    .populate("productsDiscussed", "name")
    .populate("samplesGiven.product", "name")
    .lean();

  const units = (l) => (l.productsSold || []).reduce((a, p) => a + (Number(p.quantity) || 0), 0);
  const headers = ["Date", "Time", "Representative Name", "Employee Code", "Contact Name", "Contact Type", "Specialty", "Territory", "Products Discussed", "Samples Given", "Units Sold", "Verification", "Notes"];
  const rows = logs.map((l) => [
    ymd(l.visitDate),
    fmtTime(l.visitDate),
    l.user?.name || "Unknown Representative",
    l.user?.employeeCode || "",
    l.contact?.name || "Unknown Contact",
    l.contact?.type || "",
    l.contact?.specialty || "",
    l.contact?.territory || l.user?.territory || "",
    (l.productsDiscussed || []).map((p) => p.name).filter(Boolean).join("; "),
    (l.samplesGiven || []).filter((s) => s.product).map((s) => `${s.product.name} (${s.quantity})`).join("; "),
    units(l),
    l.verification || "Verified",
    l.notes || "",
  ]);

  const byRep = new Map();
  const byTerritory = new Map();
  const contacts = new Set();
  const status = { Verified: 0, Flagged: 0, Rejected: 0 };
  logs.forEach((l) => {
    bump(byRep, l.user?.name || "Unknown Representative");
    bump(byTerritory, l.contact?.territory || "Unassigned");
    contacts.add(String(l.contact?._id));
    status[l.verification || "Verified"] += 1;
  });

  const summary = {
    totalVisits: logs.length,
    ...status,
    uniqueContacts: contacts.size,
    activeRepresentatives: byRep.size,
    unitsSold: logs.reduce((a, l) => a + units(l), 0),
    topRepresentatives: top(byRep).map(([name, visits]) => ({ name, visits })),
    topTerritories: top(byTerritory).map(([territory, visits]) => ({ territory, visits })),
  };
  const stats = [
    { label: "Total visits", value: summary.totalVisits },
    { label: "Verified", value: summary.Verified },
    { label: "Flagged", value: summary.Flagged },
    { label: "Doctors & chemists covered", value: summary.uniqueContacts },
    { label: "Active reps", value: summary.activeRepresentatives },
    { label: "Units sold", value: summary.unitsSold },
  ];
  return { title: "Visit report", headers, rows, summary, stats };
}

async function buildExpensesReport(start, end) {
  const expenses = await Expense.find({ date: { $gte: start, $lt: end } })
    .select("-receiptImage")
    .sort({ date: -1 })
    .limit(MAX_REPORT_ROWS)
    .populate("user", "name employeeCode territory")
    .lean();

  const headers = ["Date", "Representative Name", "Employee Code", "Territory", "Category", "Description", "Amount (Rs.)", "Status", "Manager Comment"];
  const rows = expenses.map((e) => [
    ymd(e.date),
    e.user?.name || "Unknown Representative",
    e.user?.employeeCode || "",
    e.user?.territory || "",
    e.category || "",
    e.description || "",
    Number(e.amount || 0),
    e.status || "",
    e.managerComment || "",
  ]);

  const total = { Pending: 0, Approved: 0, Rejected: 0 };
  const byCategory = new Map();
  const byRep = new Map();
  expenses.forEach((e) => {
    total[e.status] = (total[e.status] || 0) + Number(e.amount || 0);
    bump(byCategory, e.category || "Other", Number(e.amount || 0));
    bump(byRep, e.user?.name || "Unknown Representative", Number(e.amount || 0));
  });

  const summary = {
    totalClaims: expenses.length,
    totalAmount: total.Pending + total.Approved + total.Rejected,
    approvedAmount: total.Approved,
    pendingAmount: total.Pending,
    rejectedAmount: total.Rejected,
    overLimitClaims: expenses.filter((e) => e.overLimit).length,
    byCategory: top(byCategory, 10).map(([category, amount]) => ({ category, amount })),
    topClaimants: top(byRep).map(([name, amount]) => ({ name, amount })),
  };
  const stats = [
    { label: "Total claims", value: summary.totalClaims },
    { label: "Total claimed", value: rs(summary.totalAmount) },
    { label: "Approved", value: rs(summary.approvedAmount) },
    { label: "Pending", value: rs(summary.pendingAmount) },
    { label: "Rejected", value: rs(summary.rejectedAmount) },
    { label: "Over limit", value: summary.overLimitClaims },
  ];
  return { title: "Expense report", headers, rows, summary, stats };
}

async function buildSalesReport(start, end) {
  const logs = await CallLog.find({ visitDate: { $gte: start, $lt: end }, verification: { $ne: "Rejected" } })
    .sort({ visitDate: -1 })
    .limit(MAX_REPORT_ROWS)
    .populate("user", "name employeeCode territory")
    .populate("contact", "name territory")
    .populate("productsSold.product", "name category price")
    .populate("samplesGiven.product", "name category")
    .lean();

  const headers = ["Date", "Representative Name", "Employee Code", "Territory", "Contact Name", "Product", "Category", "Units Sold", "Unit Price (Rs.)", "Sales Value (Rs.)", "Samples Given"];
  const rows = [];
  const byProduct = new Map();
  const byRep = new Map();
  let sold = 0;
  let value = 0;
  let samples = 0;

  logs.forEach((l) => {
    const perProduct = new Map();
    (l.productsSold || []).forEach((p) => {
      if (!p.product) return;
      const key = String(p.product._id);
      const row = perProduct.get(key) || { product: p.product, sold: 0, samples: 0 };
      row.sold += Number(p.quantity) || 0;
      perProduct.set(key, row);
    });
    (l.samplesGiven || []).forEach((s) => {
      if (!s.product) return;
      const key = String(s.product._id);
      const row = perProduct.get(key) || { product: s.product, sold: 0, samples: 0 };
      row.samples += Number(s.quantity) || 0;
      perProduct.set(key, row);
    });

    perProduct.forEach((r) => {
      rows.push([
        ymd(l.visitDate),
        l.user?.name || "Unknown Representative",
        l.user?.employeeCode || "",
        l.contact?.territory || l.user?.territory || "",
        l.contact?.name || "Unknown Contact",
        r.product.name,
        r.product.category || "",
        r.sold,
        r.product.price || 0,
        r.sold * (r.product.price || 0),
        r.samples,
      ]);
      value += r.sold * (r.product.price || 0);
      sold += r.sold;
      samples += r.samples;
      bump(byProduct, r.product.name, r.sold);
      bump(byRep, l.user?.name || "Unknown Representative", r.sold);
    });
  });

  const summary = {
    totalUnitsSold: sold,
    totalSalesValue: value,
    totalSamplesGiven: samples,
    productsCovered: byProduct.size,
    topProducts: top(byProduct).filter(([, unitsSold]) => unitsSold > 0).map(([name, unitsSold]) => ({ name, unitsSold })),
    topRepresentatives: top(byRep).filter(([, unitsSold]) => unitsSold > 0).map(([name, unitsSold]) => ({ name, unitsSold })),
  };
  const stats = [
    { label: "Units sold", value: summary.totalUnitsSold },
    { label: "Sales value", value: rs(summary.totalSalesValue) },
    { label: "Samples given", value: summary.totalSamplesGiven },
    { label: "Products covered", value: summary.productsCovered },
    { label: "Best seller", value: summary.topProducts[0]?.name || "—" },
  ];
  return { title: "Sales report", headers, rows, summary, stats };
}

const builders = { visits: buildVisitsReport, expenses: buildExpensesReport, sales: buildSalesReport };

router.get("/export-report", allowRoles("Admin"), async (req, res) => {
  try {
    const type = String(req.query.type || "visits").toLowerCase();
    if (!REPORT_TYPES.includes(type)) {
      return res.status(400).json({ message: `type must be one of: ${REPORT_TYPES.join(", ")}` });
    }

    const now = new Date();
    const monthStart = ymd(new Date(now.getFullYear(), now.getMonth(), 1));
    const fromDate = parseDay(req.query.from, monthStart);
    const toDate = parseDay(req.query.to, ymd(now));
    if (!fromDate || !toDate) return res.status(400).json({ message: "from and to must be valid dates in YYYY-MM-DD format" });
    if (fromDate > toDate) return res.status(400).json({ message: "from must not be after to" });
    if ((toDate - fromDate) / DAY_MS > MAX_REPORT_DAYS) {
      return res.status(400).json({ message: `Date range cannot exceed ${MAX_REPORT_DAYS} days` });
    }

    const from = ymd(fromDate);
    const to = ymd(toDate);
    const endExclusive = new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate() + 1);

    const report = await builders[type](fromDate, endExclusive);
    const csv = toCsv(report.headers, report.rows);
    const filename = `fieldforce_${type}_${from}_to_${to}.csv`;

    if (String(req.query.format || "").toLowerCase() === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.send(`\uFEFF${csv}`);
    }

    const body = {
      type,
      from,
      to,
      rowCount: report.rows.length,
      truncated: report.rows.length >= MAX_REPORT_ROWS,
      filename,
      summary: report.summary,
      card: {
        type: "csv_report",
        payload: { reportType: type, title: report.title, from, to, filename, rowCount: report.rows.length, stats: report.stats },
      },
    };
    if (String(req.query.includeCsv || "").toLowerCase() === "true") body.csv = csv;
    res.json(body);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;

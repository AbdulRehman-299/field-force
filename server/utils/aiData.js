import mongoose from "mongoose";
import Doctor from "../models/Doctor.js";
import CallLog from "../models/CallLog.js";
import Product from "../models/Product.js";
import TourPlan from "../models/TourPlan.js";
import Expense from "../models/Expense.js";
import User from "../models/User.js";
import Attendance from "../models/Attendance.js";
import SampleStock from "../models/SampleStock.js";
import { getSettings } from "./settings.js";
import { ymd } from "./dates.js";
import { loadProducts, loadSold, loadTargets, mrRows } from "./sales.js";
import { notify } from "./notify.js";
import { validatePlanEntries, localCurrentMonth } from "../routes/tourplans.js";

// Data layer behind the AI assistant. Every function takes a "context" built by buildCtx(), which has already
// checked what the requesting user may see, so no function here can reach beyond that scope:
//   MR -> only their own records, Manager -> their team, Admin -> everyone.

export class ToolError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "ToolError";
    this.status = status;
  }
}

const DAY_MS = 86400000;
const MAX_REPORT_DAYS = 366;
const MAX_REPORT_ROWS = 20000;
const SLOTS = ["09:00 - 10:00", "10:00 - 11:00", "11:00 - 12:00", "12:00 - 13:00", "14:00 - 15:00", "15:00 - 16:00", "16:00 - 17:00", "17:00 - 18:00"];
const lowStockThreshold = () => Number(process.env.LOW_STOCK_THRESHOLD) || 10;

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
const scopeOf = (userIds) => (userIds ? { user: { $in: userIds } } : {});
const pctChange = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
const idStr = (v) => String(v?._id || v);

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

function dayStart(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

// ------------------------------------------------------------------ scope
async function canView(requester, other) {
  if (String(other._id) === String(requester._id)) return true;
  if (requester.role === "Admin") return true;
  if (requester.role === "Manager") return String(other.manager) === String(requester._id);
  return false;
}

async function scopeOfUser(u, isSelf) {
  if (u.role === "Admin") return { userIds: null, territories: null, label: "Company-wide" };
  if (u.role === "MR") {
    const own = parseTerritories(u.territory);
    return { userIds: [u._id], territories: own.length ? own : null, label: isSelf ? "Your own activity" : `${u.name}'s activity` };
  }
  const team = await User.find({ manager: u._id, isActive: true }).select("_id territory");
  const all = [...new Set(team.flatMap((t) => parseTerritories(t.territory)))];
  return {
    userIds: team.map((t) => t._id),
    territories: team.length === 0 ? [] : all.length ? all : null,
    label: isSelf ? `Your team (${team.length} representatives)` : `${u.name}'s team (${team.length} representatives)`,
  };
}

/** Resolves who the request is about and proves the requester may see them. Throws ToolError otherwise. */
export async function buildCtx(requester, { userId, mr } = {}) {
  let target = requester;
  const cleanMr = String(mr || "").trim();
  const isAllOrSelf =
    !cleanMr ||
    ["all", "company", "company-wide", "everyone"].includes(cleanMr.toLowerCase()) ||
    cleanMr.toLowerCase() === String(requester.name || "").trim().toLowerCase();

  if (userId && String(userId) !== String(requester._id)) {
    if (!mongoose.isValidObjectId(userId)) throw new ToolError("userId is not valid.", 400);
    const found = await User.findOne({ _id: userId, isActive: true }).select("name role territory manager employeeCode");
    if (!found || !(await canView(requester, found))) throw new ToolError("You are not allowed to access that user's data.", 403);
    target = found;
  } else if (!isAllOrSelf && requester.role !== "MR") {
    const candidates = await User.find({ role: "MR", isActive: true, name: new RegExp(escapeRegex(cleanMr.slice(0, 60)), "i") })
      .select("name role territory manager employeeCode")
      .limit(10);
    const allowed = [];
    for (const c of candidates) if (await canView(requester, c)) allowed.push(c);
    if (!allowed.length) throw new ToolError(`No representative matching "${cleanMr}" in your scope.`, 404);
    if (allowed.length > 1) throw new ToolError(`More than one representative matches "${cleanMr}": ${allowed.map((a) => a.name).join(", ")}. Be more specific.`, 409);
    target = allowed[0];
  }

  const isSelf = String(target._id) === String(requester._id);
  return { requester, target, isSelf, ...(await scopeOfUser(target, isSelf)) };
}

function resolvePeriod({ month, year } = {}) {
  const now = new Date();
  let y = Number(year) || now.getFullYear();
  let m = now.getMonth() + 1;
  if (typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    [y, m] = month.split("-").map(Number);
  } else if (month !== undefined && month !== "" && Number.isFinite(Number(month))) {
    m = Number(month);
    if (m < 1 || m > 12) throw new ToolError("month must be between 1 and 12.", 400);
  }
  const start = new Date(y, m - 1, 1);
  return {
    year: y,
    month: m,
    key: `${y}-${String(m).padStart(2, "0")}`,
    start,
    end: new Date(y, m, 1),
    prevStart: new Date(y, m - 2, 1),
    label: start.toLocaleString("en-US", { month: "long", year: "numeric" }),
  };
}

const widgetPrefix = (ctx) => (ctx.target.role === "MR" ? (ctx.isSelf ? "My " : `${ctx.target.name}'s `) : ctx.target.role === "Manager" ? "Team " : "");


// ----------------------------------------------------------------- search
export async function searchAll(ctx, rawQuery) {
  const q = String(rawQuery || "").trim().slice(0, 100);
  if (q.length < 2) throw new ToolError("Search text must be at least 2 characters.", 400);
  const rx = new RegExp(escapeRegex(q), "i");
  const userScope = scopeOf(ctx.userIds);
  const contactFields = [{ name: rx }, { specialty: rx }, { clinicName: rx }, { territory: rx }, { address: rx }];

  const [contacts, anyContactIds, products, people] = await Promise.all([
    Doctor.find({ ...territoryFilter(ctx.territories), $or: contactFields }).sort({ name: 1 }).limit(10).lean(),
    Doctor.find({ $or: contactFields }).select("_id").limit(100).lean(),
    Product.find({ $or: [{ name: rx }, { category: rx }, { description: rx }] }).sort({ name: 1 }).limit(50).lean(),
    User.find({ name: rx, ...(ctx.userIds ? { _id: { $in: ctx.userIds } } : {}) }).select("_id").limit(50).lean(),
  ]);

  const contactIds = anyContactIds.map((c) => c._id);
  const productIds = products.map((p) => p._id);
  const peopleIds = people.map((p) => p._id);

  const [visits, tourPlans] = await Promise.all([
    CallLog.find({ ...userScope, $or: [{ notes: rx }, { contact: { $in: contactIds } }, { productsDiscussed: { $in: productIds } }, { user: { $in: peopleIds } }] })
      .sort({ visitDate: -1 })
      .limit(10)
      .populate("user", "name employeeCode")
      .populate("contact", "name type territory")
      .populate("productsDiscussed", "name")
      .lean(),
    TourPlan.find({ ...userScope, $or: [{ month: rx }, { status: rx }, { user: { $in: peopleIds } }, { "entries.contact": { $in: contactIds } }] })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate("user", "name employeeCode")
      .populate("entries.contact", "name type")
      .lean(),
  ]);

  return {
    data: {
      query: q,
      scope: ctx.label,
      contacts: contacts.map((c) => ({ id: c._id, name: c.name, type: c.type, specialty: c.specialty, clinicName: c.clinicName, territory: c.territory, classification: c.classification })),
      visits: visits.map((v) => ({ date: ymd(v.visitDate), representative: v.user?.name || "", contact: v.contact?.name || "", contactType: v.contact?.type || "", territory: v.contact?.territory || "", products: (v.productsDiscussed || []).map((p) => p.name), verification: v.verification || "Verified", notes: v.notes || "" })),
      products: products.slice(0, 10).map((p) => ({ id: p._id, name: p.name, category: p.category, description: p.description, price: p.price })),
      tourPlans: tourPlans.map((t) => ({ id: t._id, month: t.month, status: t.status, representative: t.user?.name || "", stops: (t.entries || []).length, contacts: (t.entries || []).slice(0, 8).map((e) => ({ name: e.contact?.name || "", date: ymd(e.date), visited: Boolean(e.visited) })) })),
    },
  };
}

// -------------------------------------------------------------- inventory
const stockStatus = (qty, threshold) => (qty <= 0 ? "out" : qty <= threshold ? "low" : "in_stock");

/** Sample stock (SampleStock: one row per MR per product) for the scope in ctx. */
export async function getInventory(ctx, { query } = {}) {
  const threshold = lowStockThreshold();
  const rx = query ? new RegExp(escapeRegex(String(query).slice(0, 60)), "i") : null;

  const mrFilter = { role: "MR", isActive: true, ...(ctx.userIds ? { _id: { $in: ctx.userIds } } : {}) };
  const [products, mrs] = await Promise.all([
    Product.find(rx ? { $or: [{ name: rx }, { category: rx }] } : {}).sort({ name: 1 }).lean(),
    User.find(mrFilter).select("name territory").sort({ name: 1 }).lean(),
  ]);
  const stocks = await SampleStock.find({ user: { $in: mrs.map((m) => m._id) }, product: { $in: products.map((p) => p._id) } }).lean();

  const qty = new Map(stocks.map((s) => [`${s.user}:${s.product}`, s.quantity || 0]));
  const single = mrs.length === 1;

  const items = products.map((p) => {
    const holders = mrs.map((m) => ({ name: m.name, quantity: qty.get(`${m._id}:${p._id}`) || 0 })).sort((a, b) => b.quantity - a.quantity);
    const total = holders.reduce((a, h) => a + h.quantity, 0);
    const base = { productId: p._id, product: p.name, imageUrl: p.imageUrl || "", category: p.category || "", price: p.price || 0, quantity: total };
    if (single) return { ...base, status: stockStatus(total, threshold) };
    return {
      ...base,
      status: stockStatus(total, threshold),
      holders: holders.slice(0, 8),
      mrsOutOfStock: holders.filter((h) => h.quantity <= 0).length,
      mrsLowStock: holders.filter((h) => h.quantity > 0 && h.quantity <= threshold).length,
    };
  });

  const out = items.filter((i) => i.status === "out");
  const low = items.filter((i) => i.status === "low");
  const available = items.filter((i) => i.status !== "out").sort((a, b) => b.quantity - a.quantity);
  const totalUnits = items.reduce((a, i) => a + i.quantity, 0);

  const alerts = [];
  if (totalUnits === 0) alerts.push(single ? "No sample stock is allocated to this representative yet." : "No sample stock is allocated to any representative in this scope.");
  if (out.length && totalUnits > 0) alerts.push(`Out of stock: ${out.map((i) => i.product).join(", ")}`);
  if (low.length) alerts.push(`Low stock (${threshold} or fewer): ${low.map((i) => `${i.product} (${i.quantity})`).join(", ")}`);
  if (!single) {
    const starved = mrs.filter((m) => !items.some((i) => (qty.get(`${m._id}:${i.productId}`) || 0) > 0)).map((m) => m.name);
    if (starved.length) alerts.push(`No samples at all: ${starved.join(", ")}`);
  }

  const data = {
    scope: ctx.label,
    representatives: mrs.length,
    lowStockThreshold: threshold,
    expiryAndBatchTracked: false,
    totals: { products: items.length, inStock: items.filter((i) => i.status === "in_stock").length, low: low.length, out: out.length, totalUnits },
    canPitchAndSampleNow: available.slice(0, 8).map((i) => ({ product: i.product, category: i.category, available: i.quantity })),
    alerts,
    items: items.slice(0, 40),
  };

  return {
    data,
    widget: {
      type: "INVENTORY_WIDGET",
      payload: {
        title: single ? (ctx.isSelf ? "My sample stock" : `${mrs[0].name}'s sample stock`) : "Team sample stock",
        scopeLabel: ctx.label,
        single,
        lowStockThreshold: threshold,
        expiryTracked: false,
        totals: data.totals,
        alerts,
        items: data.items,
        generatedAt: new Date().toISOString(),
      },
    },
  };
}

// ---------------------------------------------------------------- doctors
/** Doctors in the MR's territory ranked by visit gap, matched with the samples the MR actually holds. */
export async function getDoctorInsights(ctx, { limit, perDay, startDate } = {}) {
  const mr = ctx.target;
  const isSingleMr = mr.role === "MR";

  const max = clamp(parseInt(limit, 10) || 8, 1, 20);
  const perDayN = clamp(parseInt(perDay, 10) || 4, 1, SLOTS.length);
  const today = dayStart(new Date());

  // Scope: single MR -> unki territory; Manager -> team scope; Admin -> poori company (ctx.territories = null, ctx.userIds = null)
  const docFilter = isSingleMr
    ? territoryFilter((() => { const t = parseTerritories(mr.territory); return t.length ? t : null; })())
    : territoryFilter(ctx.territories);
  const userScope = isSingleMr ? { user: mr._id } : scopeOf(ctx.userIds);

  const [contacts, lastVisits, openPlans, stocks, products, settings] = await Promise.all([
    Doctor.find(docFilter).lean(),
    CallLog.aggregate([
      { $match: { ...userScope, verification: { $ne: "Rejected" } } },
      { $group: { _id: "$contact", lastVisit: { $max: "$visitDate" }, visits: { $sum: 1 } } },
    ]),
    TourPlan.find({ ...userScope, status: { $in: ["Draft", "Pending", "Approved"] } }).select("entries").lean(),
    SampleStock.find(userScope).lean(),
    Product.find().lean(),
    getSettings(),
  ]);

  const lastByContact = new Map(lastVisits.map((l) => [String(l._id), l]));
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
      const last = lastByContact.get(String(c._id));
      return { contact: c, lastVisit: last?.lastVisit || null, visits: last?.visits || 0, daysSince: last ? Math.max(0, Math.floor((today - dayStart(last.lastVisit)) / DAY_MS)) : null };
    })
    .sort((a, b) => {
      const an = a.daysSince === null;
      const bn = b.daysSince === null;
      if (an !== bn) return an ? -1 : 1;
      if (!an && a.daysSince !== b.daysSince) return b.daysSince - a.daysSince;
      return (rank[a.contact.classification] ?? 3) - (rank[b.contact.classification] ?? 3) || a.contact.name.localeCompare(b.contact.name);
    });
  const picked = rows.slice(0, max);

  const pitched = new Map();
  if (picked.length) {
    const history = await CallLog.find({ ...userScope, contact: { $in: picked.map((r) => r.contact._id) } }).select("contact productsDiscussed samplesGiven").lean();
    history.forEach((h) => {
      const set = pitched.get(String(h.contact)) || new Set();
      (h.productsDiscussed || []).forEach((p) => set.add(String(p)));
      (h.samplesGiven || []).forEach((s) => set.add(String(s.product)));
      pitched.set(String(h.contact), set);
    });
  }

  // Aggregate stock across scope (single MR or company-wide)
  const productById = new Map(products.map((p) => [String(p._id), p]));
  const stockQty = new Map();
  stocks.forEach((s) => {
    const pid = String(s.product);
    stockQty.set(pid, (stockQty.get(pid) || 0) + (s.quantity || 0));
  });
  const pool = new Map([...stockQty].filter(([id, q]) => q > 0 && productById.has(id)));
  const carry = new Map();

  const weekend = new Set(settings.weekendDays || [0]);
  const holidays = new Set((settings.holidays || []).map((h) => h.date));
  const workingDays = [];
  const cursor = new Date(today);
  const requestedStart = parseDay(startDate, "");
  if (requestedStart && requestedStart > today) {
    cursor.setTime(requestedStart.getTime());
    cursor.setDate(cursor.getDate() - 1);
  }
  while (workingDays.length < Math.ceil(max / perDayN)) {
    cursor.setDate(cursor.getDate() + 1);
    if (!weekend.has(cursor.getDay()) && !holidays.has(ymd(cursor))) workingDays.push(ymd(cursor));
  }

  const stops = picked.map((r, i) => {
    const seen = pitched.get(String(r.contact._id)) || new Set();
    const want = r.contact.classification === "A" ? 3 : 2;
    const candidates = [...pool.entries()]
      .filter(([, q]) => q >= 1)
      .sort((a, b) => Number(seen.has(a[0])) - Number(seen.has(b[0])) || (carry.get(a[0]) || 0) - (carry.get(b[0]) || 0) || b[1] - a[1])
      .slice(0, 2);
    const samples = candidates.map(([id, q]) => {
      const take = Math.min(want, q);
      pool.set(id, q - take);
      carry.set(id, (carry.get(id) || 0) + take);
      return { productId: id, product: productById.get(id).name, quantity: take, inStock: stockQty.get(id) };
    });
    return {
      contactId: r.contact._id,
      contactName: r.contact.name,
      contactType: r.contact.type,
      specialty: r.contact.specialty || "",
      clinicName: r.contact.clinicName || "",
      territory: r.contact.territory,
      classification: r.contact.classification || "",
      lastVisitDate: r.lastVisit ? ymd(r.lastVisit) : null,
      daysSinceLastVisit: r.daysSince,
      neverVisited: r.daysSince === null,
      date: workingDays[Math.floor(i / perDayN)],
      timeSlot: SLOTS[i % perDayN],
      purpose: r.daysSince === null ? "First introductory visit" : `Follow-up visit (last seen ${r.daysSince === 0 ? "today" : r.daysSince === 1 ? "1 day ago" : `${r.daysSince} days ago`})`,
      notes: "",
      samples,
    };
  });

  const carryList = [...carry].map(([id, quantity]) => ({ productId: id, product: productById.get(id).name, quantity, inStock: stockQty.get(id) }));
  const stockUnits = [...stockQty.values()].reduce((a, b) => a + b, 0);
  const threshold = lowStockThreshold();
  const stockWarning = stockUnits === 0 ? "No sample stock is allocated in this scope right now." : null;

  const data = {
    scope: ctx.label,
    mr: isSingleMr ? { name: mr.name, territory: mr.territory || "" } : null,
    today: ymd(today),
    summary: { contactsConsidered: rows.length, neverVisited: rows.filter((r) => r.daysSince === null).length, alreadyPlannedSkipped: alreadyPlanned.size },
    stock: { totalUnits: stockUnits, inStockProducts: [...stockQty].filter(([, q]) => q > threshold).length, lowProducts: [...stockQty].filter(([, q]) => q > 0 && q <= threshold).length, warning: stockWarning },
    doctors: stops.map((s) => ({ name: s.contactName, type: s.contactType, specialty: s.specialty, territory: s.territory, classification: s.classification, lastVisitDate: s.lastVisitDate, daysSinceLastVisit: s.daysSinceLastVisit, neverVisited: s.neverVisited, suggestedDate: s.date, timeSlot: s.timeSlot, samplesToCarry: s.samples.map((x) => `${x.product} x${x.quantity}`) })),
    carry: carryList,
  };

  const widget =
    ctx.isSelf && isSingleMr
      ? { type: "TOUR_PLAN_WIDGET", payload: { title: "Suggested tour plan", area: mr.territory || "All areas", stops, carry: carryList, stockWarning, generatedAt: new Date().toISOString() } }
      : null;

  return { data, widget };
}

// --------------------------------------------------------------- reports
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

async function buildVisitsReport(start, end, userIds) {
  const logs = await CallLog.find({ ...scopeOf(userIds), visitDate: { $gte: start, $lt: end } })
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

async function buildExpensesReport(start, end, userIds) {
  const expenses = await Expense.find({ ...scopeOf(userIds), date: { $gte: start, $lt: end } })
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

async function buildSalesReport(start, end, userIds) {
  const logs = await CallLog.find({ ...scopeOf(userIds), visitDate: { $gte: start, $lt: end }, verification: { $ne: "Rejected" } })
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


function toExportWidget(ctx, report, { type, filename, label, buttonLabel }) {
  return {
    type: "CSV_EXPORT",
    payload: {
      kind: type,
      title: `${widgetPrefix(ctx)}${report.title.charAt(0).toLowerCase()}${report.title.slice(1)}`.replace(/^./, (c) => c.toUpperCase()),
      periodLabel: label,
      scopeLabel: ctx.label,
      filename,
      csvContent: toCsv(report.headers, report.rows),
      rowCount: report.rows.length,
      stats: report.stats,
      buttonLabel,
    },
  };
}

const compactExpenseRows = (rows) =>
  rows.slice(0, 40).map((r) => ({ date: r[0], representative: r[1], category: r[4], description: r[5], amountRs: r[6], status: r[7] }));

export async function getExpenses(ctx, { month, year, includeCsv } = {}) {
  const p = resolvePeriod({ month, year });
  const report = await buildExpensesReport(p.start, p.end, ctx.userIds);
  const filename = `fieldforce_expenses_${p.key}.csv`;
  const widget = toExportWidget(ctx, report, { type: "expenses", filename, label: p.label, buttonLabel: "Download Expenses CSV" });
  const data = {
    period: { month: p.month, year: p.year, label: p.label },
    scope: ctx.label,
    rowCount: report.rows.length,
    summary: report.summary,
    filename,
    rows: compactExpenseRows(report.rows),
    note: "A downloadable CSV card is attached to your reply automatically. Do not paste CSV text.",
  };
  if (includeCsv) data.csvContent = widget.payload.csvContent;
  return { data, widget };
}

export async function getReport(ctx, { type = "visits", from, to } = {}) {
  type = String(type).toLowerCase();
  if (!REPORT_TYPES.includes(type)) throw new ToolError(`type must be one of: ${REPORT_TYPES.join(", ")}`, 400);
  const now = new Date();
  const fromDate = parseDay(from, ymd(new Date(now.getFullYear(), now.getMonth(), 1)));
  const toDate = parseDay(to, ymd(now));
  if (!fromDate || !toDate) throw new ToolError("from and to must be valid dates in YYYY-MM-DD format.", 400);
  if (fromDate > toDate) throw new ToolError("from must not be after to.", 400);
  if ((toDate - fromDate) / DAY_MS > MAX_REPORT_DAYS) throw new ToolError(`Date range cannot exceed ${MAX_REPORT_DAYS} days.`, 400);

  const report = await builders[type](fromDate, new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate() + 1), ctx.userIds);
  const label = `${ymd(fromDate)} to ${ymd(toDate)}`;
  const filename = `fieldforce_${type}_${ymd(fromDate)}_to_${ymd(toDate)}.csv`;
  const widget = toExportWidget(ctx, report, { type, filename, label, buttonLabel: `Download ${type.charAt(0).toUpperCase()}${type.slice(1)} CSV` });
  return {
    data: { type, from: ymd(fromDate), to: ymd(toDate), scope: ctx.label, rowCount: report.rows.length, filename, summary: report.summary, note: "A downloadable CSV card is attached to your reply automatically. Do not paste CSV text." },
    widget,
  };
}

// ------------------------------------------------------- monthly summary
/** One scoped bundle of facts for a month: raw material for "how was my month" answers and newsletters. */
export async function getMonthlySummary(ctx, { month, year } = {}) {
  const p = resolvePeriod({ month, year });
  const { start, end, prevStart, key: monthKey } = p;
  const scope = scopeOf(ctx.userIds);
  const isManagerOrAdmin = ctx.target.role !== "MR";

  const mrFilter = { role: "MR", isActive: true, ...(ctx.userIds ? { _id: { $in: ctx.userIds } } : {}) };
  const [mrs, logs, prevLogs, expenses, prevExpenses, plans, attendance, newProducts, newContacts, products, stocks] = await Promise.all([
    User.find(mrFilter).select("name territory").lean(),
    CallLog.find({ ...scope, visitDate: { $gte: start, $lt: end } }).limit(MAX_REPORT_ROWS).populate("user", "name").populate("contact", "territory").populate("productsSold.product", "name price").populate("samplesGiven.product", "name").lean(),
    CallLog.find({ ...scope, visitDate: { $gte: prevStart, $lt: start }, verification: { $ne: "Rejected" } }).limit(MAX_REPORT_ROWS).populate("productsSold.product", "price").lean(),
    Expense.find({ ...scope, date: { $gte: start, $lt: end } }).select("-receiptImage").lean(),
    Expense.find({ ...scope, date: { $gte: prevStart, $lt: start } }).select("amount").lean(),
    TourPlan.find({ ...scope, month: monthKey }).lean(),
    Attendance.find({ ...scope, date: { $gte: `${monthKey}-01`, $lte: `${monthKey}-31` } }).populate("user", "name").select("late locationFlag user").lean(),
    Product.find({ createdAt: { $gte: start, $lt: end } }).select("name category").lean(),
    Doctor.countDocuments({ ...territoryFilter(ctx.territories), createdAt: { $gte: start, $lt: end } }),
    loadProducts(),
    SampleStock.find(ctx.userIds ? { user: { $in: ctx.userIds } } : {}).select("quantity").lean(),
  ]);

  const status = { Verified: 0, Flagged: 0, Rejected: 0 };
  const contacts = new Set();
  const visitsByRep = new Map();
  const visitsByTerritory = new Map();
  const productAgg = new Map();
  const salesByRep = new Map();
  const samplesAgg = new Map();
  let units = 0;
  let value = 0;
  let samples = 0;
  logs.forEach((l) => {
    status[l.verification || "Verified"] += 1;
    contacts.add(idStr(l.contact));
    bump(visitsByRep, l.user?.name || "Unknown");
    bump(visitsByTerritory, l.contact?.territory || "Unassigned");
    (l.samplesGiven || []).forEach((s) => {
      const q = Number(s.quantity) || 0;
      samples += q;
      if (s.product) bump(samplesAgg, s.product.name, q);
    });
    if (l.verification === "Rejected") return;
    (l.productsSold || []).forEach((s) => {
      if (!s.product) return;
      const q = Number(s.quantity) || 0;
      const v = q * (s.product.price || 0);
      units += q;
      value += v;
      const row = productAgg.get(s.product.name) || { units: 0, value: 0 };
      row.units += q;
      row.value += v;
      productAgg.set(s.product.name, row);
      const rep = salesByRep.get(l.user?.name || "Unknown") || { units: 0, value: 0 };
      rep.units += q;
      rep.value += v;
      salesByRep.set(l.user?.name || "Unknown", rep);
    });
  });
  const prevValue = prevLogs.reduce((a, l) => a + (l.productsSold || []).reduce((b, s) => b + (Number(s.quantity) || 0) * (s.product?.price || 0), 0), 0);

  const mrIds = mrs.map((u) => u._id);
  const [{ sold }, { map: targetMap }] = await Promise.all([loadSold(mrIds, monthKey), loadTargets(mrIds, monthKey)]);
  let targetValue = 0;
  let targetSold = 0;
  const achievers = [];
  mrs.forEach((u) => {
    const { totals } = mrRows({ userId: String(u._id), products, sold, targets: targetMap });
    if (totals.targetValue > 0) {
      targetValue += totals.targetValue;
      targetSold += totals.soldValue;
      achievers.push({ name: u.name, percent: totals.percent, soldValue: totals.soldValue, targetValue: totals.targetValue });
    }
  });
  achievers.sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0));

  const expenseTotals = { Pending: 0, Approved: 0, Rejected: 0 };
  const byCategory = new Map();
  expenses.forEach((e) => {
    expenseTotals[e.status] = (expenseTotals[e.status] || 0) + Number(e.amount || 0);
    bump(byCategory, e.category || "Other", Number(e.amount || 0));
  });
  const expenseTotal = expenseTotals.Pending + expenseTotals.Approved + expenseTotals.Rejected;
  const prevExpenseTotal = prevExpenses.reduce((a, e) => a + Number(e.amount || 0), 0);

  const planStatus = {};
  let plannedStops = 0;
  let visitedStops = 0;
  plans.forEach((pl) => {
    planStatus[pl.status] = (planStatus[pl.status] || 0) + 1;
    plannedStops += (pl.entries || []).length;
    visitedStops += (pl.entries || []).filter((e) => e.visited).length;
  });

  const threshold = lowStockThreshold();
  const stockByProduct = stocks.reduce((a, s) => a + (s.quantity || 0), 0);

  const summary = {
    scope: { role: ctx.target.role, label: ctx.label, representatives: mrs.length },
    month: monthKey,
    monthLabel: p.label,
    isCurrentMonth: monthKey === ymd(new Date()).slice(0, 7),
    visits: { total: logs.length, verified: status.Verified, flagged: status.Flagged, rejected: status.Rejected, uniqueContactsCovered: contacts.size, previousMonthTotal: prevLogs.length, changePercent: pctChange(logs.length, prevLogs.length) },
    samples: { distributed: samples, topProducts: top(samplesAgg, 5).map(([name, quantity]) => ({ name, quantity })), unitsStillInStock: stockByProduct, lowStockThreshold: threshold },
    sales: {
      unitsSold: units,
      valueRs: value,
      previousMonthValueRs: prevValue,
      changePercent: pctChange(value, prevValue),
      topProducts: [...productAgg].sort((a, b) => b[1].value - a[1].value).filter(([, v]) => v.value > 0).slice(0, 5).map(([name, v]) => ({ name, unitsSold: v.units, valueRs: v.value })),
    },
    targets: {
      representativesWithTargets: achievers.length,
      targetValueRs: targetValue,
      soldValueRs: targetSold,
      percentAchieved: targetValue > 0 ? Math.round((targetSold / targetValue) * 100) : null,
      topAchievers: isManagerOrAdmin ? achievers.slice(0, 3) : [],
    },
    expenses: {
      claims: expenses.length,
      totalRs: expenseTotal,
      approvedRs: expenseTotals.Approved,
      pendingRs: expenseTotals.Pending,
      rejectedRs: expenseTotals.Rejected,
      previousMonthTotalRs: prevExpenseTotal,
      changePercent: pctChange(expenseTotal, prevExpenseTotal),
      byCategory: top(byCategory, 6).map(([category, amountRs]) => ({ category, amountRs })),
    },
    tourPlans: { plans: plans.length, byStatus: planStatus, plannedStops, visitedStops },
    attendance: { punchIns: attendance.length, late: attendance.filter((a) => a.late).length, locationFlagged: attendance.filter((a) => a.locationFlag).length },
    newProducts: newProducts.map((x) => ({ name: x.name, category: x.category })),
    newContactsAdded: newContacts,
  };

  if (isManagerOrAdmin) {
    // Per-person attendance and rankings are only for Managers/Admins; an MR's summary never contains other people.
    const att = new Map();
    attendance.forEach((a) => {
      const row = att.get(a.user?.name || "Unknown") || { punchIns: 0, late: 0 };
      row.punchIns += 1;
      row.late += a.late ? 1 : 0;
      att.set(a.user?.name || "Unknown", row);
    });
    summary.team = {
      topByVisits: top(visitsByRep, 3).map(([name, visits]) => ({ name, visits })),
      topBySales: [...salesByRep].sort((a, b) => b[1].value - a[1].value).filter(([, v]) => v.value > 0).slice(0, 3).map(([name, v]) => ({ name, unitsSold: v.units, valueRs: v.value })),
      topTerritories: top(visitsByTerritory, 3).map(([territory, visits]) => ({ territory, visits })),
      attendanceByRepresentative: [...att].map(([name, v]) => ({ name, ...v })),
    };
  }

  return { data: summary };
}

// ------------------------------------------------------- tour plan create
const clip = (v, n) => String(v ?? "").trim().slice(0, n);

/** Creates tour plan(s) with exactly the validation, defaults and manager notification of POST/PUT /api/tourplans. */
export async function createTourPlan(requester, { stops, submit } = {}) {
  if (requester.role !== "MR") throw new ToolError("Only medical representatives can create tour plans.", 403);
  if (!Array.isArray(stops) || !stops.length) throw new ToolError("Add at least one stop.", 400);
  if (stops.length > 60) throw new ToolError("A tour plan can have at most 60 stops per request.", 400);

  const byMonth = new Map();
  for (const [i, s] of stops.entries()) {
    const contact = s.contactId || s.contact;
    if (!mongoose.isValidObjectId(contact)) throw new ToolError(`Stop ${i + 1}: contact is not valid.`, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s.date || ""))) throw new ToolError(`Stop ${i + 1}: date must be YYYY-MM-DD.`, 400);
    const entry = { contact, date: s.date, timeSlot: clip(s.timeSlot, 40), purpose: clip(s.purpose, 140), notes: clip(s.notes, 300) };
    const month = s.date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) || []), entry]);
  }

  for (const [month, entries] of byMonth) {
    if (month < localCurrentMonth()) throw new ToolError("Past months are not allowed in tour plans.", 400);
    const seen = new Set();
    for (const e of entries) {
      const key = `${e.contact}|${e.date}`;
      if (seen.has(key)) throw new ToolError(`The same contact is planned twice on ${e.date}.`, 400);
      seen.add(key);
    }
    const err = await validatePlanEntries(entries, requester.territory);
    if (err) throw new ToolError(err, 400);
  }

  const plans = [];
  for (const [month, entries] of [...byMonth].sort()) {
    const plan = await TourPlan.create({ user: requester._id, month, entries, status: submit ? "Pending" : "Draft" });
    if (submit && requester.manager) {
      await notify(requester.manager, { title: "Tour plan awaiting approval", text: `${requester.name}: ${plan.month}`, link: `/manager/approvals/plans/${plan._id}`, type: "plan" });
    }
    plans.push({ id: plan._id, month: plan.month, status: plan.status, stops: entries.length });
  }
  return { data: { plans, submitted: Boolean(submit) } };
}

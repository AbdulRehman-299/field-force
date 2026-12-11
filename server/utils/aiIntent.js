import { buildCtx, getInventory, getDoctorInsights, getExpenses, getReport, getMonthlySummary } from "./aiData.js";
import { ymd } from "./dates.js";

// Works out what the user is asking for (English / Roman Urdu), fetches the matching data from MongoDB with the user's own
// permissions, and returns it as context for the language model plus ready-made widgets. This is what makes the assistant
// aware of real stock, visit gaps and expenses even if the n8n agent forgets to call a tool.

const ROMAN_URDU = /\b(mujhe|mera|meri|mere|batao|bata|banao|bana|dikhao|dikha|karo|chahiye|kya|kaun|kis|kisse|kitna|kitne|kab|mahine|mahina|pichle|pichhle|dawai|dawaiyan|kharcha|kharch|milna|milun|milu|hai|hain|aap|apna|apni|apne|nikalo|wala|wali|abhi|sab|ka|ki|ko|se)\b/gi;

const STRONG_ROMAN_URDU = /\b(mujhe|mera|meri|mere|batao|banao|dikhao|chahiye|kya|kitna|kitne|kharcha|pichle|pichhle|mahine|dawai|milna|nikalo|aap)\b/i;

export const detectLanguage = (text) => (STRONG_ROMAN_URDU.test(text) || (String(text).match(ROMAN_URDU) || []).length >= 2 ? "ur" : "en");

const MONTH_NAMES = { january: 1, jan: 1, february: 2, feb: 2, march: 3, april: 4, apr: 4, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12 };

export function parsePeriod(text, now = new Date()) {
  const t = String(text).toLowerCase();
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  if (/(last|previous|prev)\s+month|pichle\s+mah|pichhle\s+mah|guzishta/.test(t)) {
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  } else {
    let named = Object.entries(MONTH_NAMES).find(([name]) => new RegExp(`\\b${name}\\b`).test(t))?.[1];
    if (!named && /\bmay\s+(20\d\d|ka|ki|ke|month|report|newsletter|expenses?)\b/.test(t)) named = 5;
    if (named) {
      m = named;
      if (m > now.getMonth() + 1) y -= 1;
    }
  }
  const year = t.match(/\b(20\d\d)\b/);
  if (year) y = Number(year[1]);
  return { month: m, year: y };
}

export function detectIntents(message, role) {
  const t = String(message).toLowerCase();
  const has = (...res) => res.some((r) => r.test(t));
  const intents = new Set();

  const csvWords = has(/\bcsv\b/, /download/, /export/, /excel/, /spreadsheet/, /\bsheet\b/, /\bfile\b/, /\breport\b/);

  if (role === "MR" && has(/tour\s*plan/, /who\s+(should|do)\s+i\s+(meet|visit)/, /meet\s+next/, /overdue/, /\b(kis|kisse|kis\s+ko|kaun)\b.*\b(mil|visit|jana)/, /milna\s+chahiye/, /\bplan\b.*\b(bana|banao|make|create|draft)/, /\b(bana|banao|make|create|draft)\b.*\bplan\b/, /visit\s+(plan|schedule)/, /which\s+doctors?/)) {
    intents.add("tour_plan");
  }
  if (has(/\bstock\b/, /inventory/, /\bsamples?\b/, /medicines?/, /dawai/, /in\s+stock/, /expiry/, /\bbatch\b/, /low\s+stock/, /what\s+can\s+i\s+(pitch|carry|give)/, /kya\s+(pitch|le\s+jaun)/)) {
    intents.add("inventory");
  }
  if (has(/expenses?/, /kharch/, /\bclaims?\b/)) {
    intents.add("expenses");
    if (csvWords) intents.add("expenses_csv");
  }
  if (csvWords && has(/\bvisits?\b/, /call\s*logs?/)) intents.add("report_visits");
  if (csvWords && has(/\bsales?\b/, /\bsold\b/)) intents.add("report_sales");
  if (has(/news\s*letter/, /monthly\s+(report|summary|digest)/, /mahine\s+(ka|ki)\s+(report|summary)/)) intents.add("newsletter");
  if (has(/summary/, /how\s+(am|is|are)\s+(i|my|the|we)/, /kaisa\s+(raha|gaya)/, /performance/, /\btargets?\b/, /kitne\s+visits?/, /overview/)) intents.add("summary");
  return intents;
}

const compactInventory = (d) => ({ ...d, items: d.items.slice(0, 15) });

/**
 * @returns {{intents:string[], language:string, period:object, context:object, widgets:Array, task:(string|null), summary:(object|null)}}
 */
export async function preloadForMessage(requester, message) {
  const intents = detectIntents(message, requester.role);
  const language = detectLanguage(message);
  const period = parsePeriod(message);
  const ctx = await buildCtx(requester, {});
  const today = ymd(new Date());

  const context = {
    user: { name: requester.name, role: requester.role, territory: requester.territory || "" },
    today,
    scope: ctx.label,
    dataNotes: ["All figures come straight from the FieldForce database, limited to what this user is allowed to see.", "Sample stock is tracked per MR per product (SampleStock). Batch numbers and expiry dates are NOT tracked in this system."],
    errors: [],
  };
  const widgets = [];
  let summary = null;
  let task = null;

  const run = async (name, fn) => {
    try {
      return await fn();
    } catch (err) {
      context.errors.push(`${name}: ${err.message}`);
      return null;
    }
  };

  // Stock awareness for every MR message; Managers/Admins get it when they ask about stock.
  if (intents.has("inventory") || requester.role === "MR") {
    const inv = await run("inventory", () => getInventory(ctx, {}));
    if (inv) {
      context.inventory = compactInventory(inv.data);
      if (intents.has("inventory")) widgets.push(inv.widget);
    }
  }

  if (intents.has("tour_plan")) {
    const doc = await run("doctorInsights", () => getDoctorInsights(ctx, {}));
    if (doc) {
      context.doctorInsights = doc.data;
      if (doc.widget) widgets.push(doc.widget);
    }
  }

  if (intents.has("expenses")) {
    const ex = await run("expenses", () => getExpenses(ctx, period));
    if (ex) {
      context.expenses = { period: ex.data.period, scope: ex.data.scope, rowCount: ex.data.rowCount, summary: ex.data.summary };
      if (intents.has("expenses_csv")) widgets.push(ex.widget);
    }
  }

  for (const type of ["visits", "sales"]) {
    if (intents.has(`report_${type}`)) {
      const from = ymd(new Date(period.year, period.month - 1, 1));
      const to = ymd(new Date(period.year, period.month, 0));
      const rep = await run(`${type}Report`, () => getReport(ctx, { type, from, to }));
      if (rep) {
        context[`${type}Report`] = rep.data;
        widgets.push(rep.widget);
      }
    }
  }

  if (intents.has("newsletter") || intents.has("summary")) {
    const sum = await run("monthlySummary", () => getMonthlySummary(ctx, period));
    if (sum) {
      summary = sum.data;
      context.monthlySummary = sum.data;
    }
    if (intents.has("newsletter")) task = "newsletter";
  }

  context.widgetsAttached = widgets.map((w) => w.type);
  context.task = task;
  return { intents: [...intents], language, period, context, widgets, task, summary };
}

const PRIORITY = ["TOUR_PLAN_WIDGET", "CSV_EXPORT", "NEWSLETTER_WIDGET", "INVENTORY_WIDGET"];

export function pickAction(candidates) {
  const valid = candidates.filter((c) => c && c.type && c.payload);
  for (const type of PRIORITY) {
    const found = valid.find((c) => c.type === type);
    if (found) return found;
  }
  return valid[0] || null;
}

export function newsletterWidget(markdown, summary) {
  const lines = String(markdown).trim().split("\n");
  let title = summary ? `${summary.monthLabel} Newsletter` : "Monthly newsletter";
  if (/^#{1,3}\s+/.test(lines[0] || "")) title = lines.shift().replace(/^#{1,3}\s+/, "").trim() || title;
  return {
    type: "NEWSLETTER_WIDGET",
    payload: { title, month: summary?.month || "", monthLabel: summary?.monthLabel || "", scopeLabel: summary?.scope?.label || "", markdown: lines.join("\n").trim() },
  };
}

const rs = (n) => `Rs. ${Math.round(n || 0).toLocaleString("en-US")}`;

/** Deterministic newsletter used only when the language model is unavailable. */
export function fallbackNewsletter(s) {
  const v = s.visits;
  const parts = [
    `# ${s.monthLabel} Newsletter`,
    `Here is how ${s.scope.label.toLowerCase()} performed in ${s.monthLabel}.`,
    `### Highlights`,
    `- **${v.total} visits** logged (${v.verified} verified, ${v.flagged} flagged), reaching **${v.uniqueContactsCovered}** doctors and chemists${v.changePercent !== null ? `, ${v.changePercent >= 0 ? "up" : "down"} ${Math.abs(v.changePercent)}% on last month` : ""}.`,
    `- **${s.samples.distributed} samples** handed out.`,
    s.sales.valueRs > 0 ? `- Sales of **${rs(s.sales.valueRs)}** (${s.sales.unitsSold} units).` : null,
    s.targets.percentAchieved !== null ? `- Target achievement: **${s.targets.percentAchieved}%**.` : null,
    `- Expenses claimed: **${rs(s.expenses.totalRs)}** across ${s.expenses.claims} claims.`,
    s.tourPlans.plans ? `- Tour plans: ${s.tourPlans.plans}, covering ${s.tourPlans.plannedStops} planned stops (${s.tourPlans.visitedStops} completed).` : null,
    s.team?.topByVisits?.length ? `### Top performers\n${s.team.topByVisits.map((t, i) => `${i + 1}. ${t.name} (${t.visits} visits)`).join("\n")}` : null,
    s.newProducts.length ? `### New products\n${s.newProducts.map((p) => `- ${p.name}`).join("\n")}` : null,
    `Keep up the great work!`,
  ];
  return parts.filter(Boolean).join("\n\n");
}

export function fallbackReply({ widgets, language, hadN8n }) {
  const w = widgets[0];
  const ur = language === "ur";
  if (!w) return null;
  const note = hadN8n === false ? (ur ? "\n\n_(AI text service abhi connected nahi hai, is liye seedha data dikha raha hoon.)_" : "\n\n_(The AI text service isn't connected, so this is a direct data view.)_") : "";
  if (w.type === "TOUR_PLAN_WIDGET") {
    const p = w.payload;
    const never = p.stops.filter((s) => s.neverVisited).length;
    return (ur
      ? `Maine aap ki visit history aur sample stock dekh kar **${p.stops.length} stops** ka plan banaya hai${never ? ` (${never} doctors se abhi tak mulaqat nahi hui)` : ""}. Neeche card mein jo change karna ho kar lein, phir button dabayein to plan manager ke paas approval ke liye chala jayega.${p.stockWarning ? `\n\n⚠️ ${p.stockWarning}` : ""}`
      : `I checked your visit history and sample stock and drafted a plan with **${p.stops.length} stops**${never ? ` (${never} doctors never visited)` : ""}. Edit anything in the card below, then press the button to send it to your manager.${p.stockWarning ? `\n\n⚠️ ${p.stockWarning}` : ""}`) + note;
  }
  if (w.type === "CSV_EXPORT") {
    const p = w.payload;
    return (ur ? `**${p.title}** (${p.periodLabel}) taiyar hai, ${p.rowCount} rows. Neeche button se CSV download kar lein.` : `**${p.title}** (${p.periodLabel}) is ready with ${p.rowCount} rows. Use the button below to download the CSV.`) + note;
  }
  if (w.type === "INVENTORY_WIDGET") {
    const t = w.payload.totals;
    return (ur ? `Stock status: ${t.inStock} products theek, ${t.low} kam, ${t.out} khatam (total ${t.totalUnits} units).${w.payload.alerts.length ? `\n\n${w.payload.alerts.map((a) => `- ${a}`).join("\n")}` : ""}` : `Stock status: ${t.inStock} products in stock, ${t.low} low, ${t.out} out (${t.totalUnits} units in total).${w.payload.alerts.length ? `\n\n${w.payload.alerts.map((a) => `- ${a}`).join("\n")}` : ""}`) + note;
  }
  return null;
}

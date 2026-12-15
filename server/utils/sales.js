import CallLog from "../models/CallLog.js";
import Product from "../models/Product.js";
import Target from "../models/Target.js";

export function monthRange(month) {
  const [y, m] = month.split("-").map(Number);
  return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1) };
}

export const pct = (value, total) => (total > 0 ? Math.round((value / total) * 100) : null);

/**
 * Packs sold per user and product in a month (Rejected visits excluded). Values are NOT stored:
 * they are always quantity x the product's current price, so a price change updates every figure.
 */
export async function loadSold(userIds, month) {
  const { from, to } = monthRange(month);
  const logs = await CallLog.find({ user: { $in: userIds }, visitDate: { $gte: from, $lt: to }, verification: { $ne: "Rejected" } })
    .select("user productsSold contact")
    .populate("contact", "territory");
  const sold = new Map(); // `${user}|${product}` -> packs
  const terr = new Map(); // `${territory}|${user}|${product}` -> packs
  const visits = new Map(); // user -> visit count
  for (const l of logs) {
    const u = String(l.user);
    visits.set(u, (visits.get(u) || 0) + 1);
    const territory = l.contact?.territory || "Unassigned";
    for (const p of l.productsSold || []) {
      const q = Number(p.quantity) || 0;
      if (!q) continue;
      const k = `${u}|${p.product}`;
      sold.set(k, (sold.get(k) || 0) + q);
      const tk = `${territory}|${u}|${p.product}`;
      terr.set(tk, (terr.get(tk) || 0) + q);
    }
  }
  return { sold, terr, visits };
}

export async function loadTargets(userIds, month) {
  const docs = await Target.find({ user: { $in: userIds }, month });
  const map = new Map(); // `${user}|${product}` -> packs
  const visits = new Map();
  for (const t of docs) {
    visits.set(String(t.user), t.visits || 0);
    for (const p of t.products || []) map.set(`${t.user}|${p.product}`, p.quantity || 0);
  }
  return { map, visits };
}

export async function loadProducts() {
  const products = await Product.find().sort({ name: 1 }).select("name category price imageUrl");
  return products;
}

/** Per-product rows for one MR plus totals. */
export function mrRows({ userId, products, sold, targets }) {
  const rows = products.map((p) => {
    const price = p.price || 0;
    const soldQty = sold.get(`${userId}|${p._id}`) || 0;
    const targetQty = targets.get(`${userId}|${p._id}`) || 0;
    return {
      product: { _id: p._id, name: p.name, category: p.category, price, imageUrl: p.imageUrl || "" },
      targetQty,
      soldQty,
      remainingQty: Math.max(0, targetQty - soldQty),
      soldValue: soldQty * price,
      targetValue: targetQty * price,
      remainingValue: Math.max(0, targetQty - soldQty) * price,
      percent: pct(soldQty, targetQty),
    };
  });
  const soldValue = rows.reduce((a, r) => a + r.soldValue, 0);
  const targetValue = rows.reduce((a, r) => a + r.targetValue, 0);
  return {
    rows,
    totals: {
      soldValue,
      targetValue,
      remainingValue: Math.max(0, targetValue - soldValue),
      soldUnits: rows.reduce((a, r) => a + r.soldQty, 0),
      targetUnits: rows.reduce((a, r) => a + r.targetQty, 0),
      percent: pct(soldValue, targetValue),
    },
  };
}

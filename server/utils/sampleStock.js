import mongoose from "mongoose";
import SampleStock from "../models/SampleStock.js";

// Sample stock helpers that work on the raw collection, so they stay correct even when the data was edited by hand
// in MongoDB (numbers saved as text, ids saved as text, or the same product listed twice for one MR).

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const col = () => SampleStock.collection;
const idMatch = (v) => ({ $in: [oid(v), String(v)] });
const num = (v) => {
  const n = Number(String(v));
  return Number.isFinite(n) ? n : 0;
};

async function rawDocs(user, product) {
  return col().find({ user: idMatch(user), product: idMatch(product) }).sort({ _id: 1 }).toArray();
}

/** How many units this MR holds of one product (adds up duplicate rows). */
export async function stockHeld(user, product) {
  return (await rawDocs(user, product)).reduce((a, d) => a + Math.max(0, num(d.quantity)), 0);
}

/** Take `qty` units out. Returns a list of edits (to undo them) or null when there is not enough. */
export async function takeSamples(user, product, qty) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const docs = await rawDocs(user, product);
    if (docs.reduce((a, d) => a + Math.max(0, num(d.quantity)), 0) < qty) return null;
    let left = qty;
    const done = [];
    let clash = false;
    for (const d of docs) {
      if (left <= 0) break;
      const have = Math.max(0, num(d.quantity));
      if (have <= 0) continue;
      const take = Math.min(have, left);
      // Only succeeds if nobody changed the row since we read it.
      const r = await col().updateOne({ _id: d._id, quantity: d.quantity }, { $set: { quantity: have - take, updatedAt: new Date() } });
      if (r.matchedCount !== 1) {
        clash = true;
        break;
      }
      done.push({ _id: d._id, take });
      left -= take;
    }
    if (!clash) return done;
    await undoTake(done);
  }
  return null;
}

export async function undoTake(done) {
  for (const t of done || []) await col().updateOne({ _id: t._id }, { $inc: { quantity: t.take } });
}

/** Put `qty` units back (used when a visit is rejected). */
export async function addSamples(user, product, qty) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const docs = await rawDocs(user, product);
    if (!docs.length) {
      try {
        await SampleStock.create({ user, product, quantity: qty });
        return;
      } catch {
        continue;
      }
    }
    const d = docs[0];
    const r = await col().updateOne({ _id: d._id, quantity: d.quantity }, { $set: { quantity: Math.max(0, num(d.quantity)) + qty, updatedAt: new Date() } });
    if (r.matchedCount === 1) return;
  }
}

/** One row per MR per product, quantities added up. */
export function mergeStockRows(rows) {
  const map = new Map();
  for (const r of rows) {
    const o = typeof r.toObject === "function" ? r.toObject() : { ...r };
    const key = `${o.user?._id || o.user}-${o.product?._id || o.product}`;
    const hit = map.get(key);
    if (hit) hit.quantity = (hit.quantity || 0) + (o.quantity || 0);
    else map.set(key, o);
  }
  return [...map.values()];
}

/** Startup clean-up (safe to run every time): quantities become numbers, ids become ObjectIds, duplicates merge. */
export async function normalizeSampleStock() {
  try {
    const all = await col().find({}).toArray();
    const groups = new Map();
    for (const d of all) {
      const key = `${String(d.user)}-${String(d.product)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(d);
    }
    let fixed = 0;
    for (const docs of groups.values()) {
      const keep = docs[0];
      const total = docs.reduce((a, d) => a + Math.max(0, num(d.quantity)), 0);
      const needsFix = docs.length > 1 || typeof keep.quantity !== "number" || typeof keep.user === "string" || typeof keep.product === "string";
      if (!needsFix) continue;
      await col().updateOne({ _id: keep._id }, { $set: { quantity: Math.floor(total), user: oid(keep.user), product: oid(keep.product), updatedAt: new Date() } });
      for (const d of docs.slice(1)) await col().deleteOne({ _id: d._id });
      fixed += 1;
    }
    if (fixed) console.log(`Migration: cleaned ${fixed} sample stock row(s) (numbers saved as text or duplicate rows).`);
  } catch (err) {
    console.error("sample stock clean-up failed:", err.message);
  }
}

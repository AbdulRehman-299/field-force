import crypto from "crypto";
import express from "express";
import Product from "../models/Product.js";
import SampleStock from "../models/SampleStock.js";
import CallLog from "../models/CallLog.js";
import { buildNewsletterPdfBuffer } from "../utils/newsletterPdf.js";

const router = express.Router();

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lowStockThreshold = () => Number(process.env.LOW_STOCK_THRESHOLD) || 10;

function secretMatch(receivedRaw, expected) {
  const received = Buffer.from(String(receivedRaw || ""));
  const wanted = Buffer.from(expected);
  return received.length === wanted.length && crypto.timingSafeEqual(received, wanted);
}

/**
 * Reuses N8N_WEBHOOK_SECRET for external WhatsApp tool requests.
 * Query-param fallback (?secret=) is enabled ONLY for /newsletter-pdf so WAHA Core sendFile can fetch via URL.
 */
function whatsappSecretGate({ allowQuery = false } = {}) {
  return (req, res, next) => {
    const expected = process.env.N8N_WEBHOOK_SECRET;
    if (!expected) {
      return res.status(503).json({ message: "WhatsApp tools are disabled: N8N_WEBHOOK_SECRET is not set on the server." });
    }
    const headerOk = secretMatch(req.headers["x-webhook-secret"], expected);
    const queryOk = allowQuery && secretMatch(req.query.secret, expected);
    if (!headerOk && !queryOk) {
      return res.status(401).json({ message: "Invalid or missing webhook secret." });
    }
    next();
  };
}

// 1. Medicine catalog for external Doctors & Chemists (no internal IDs or audit fields)
router.get("/catalog", whatsappSecretGate(), async (req, res) => {
  try {
    const q = String(req.query.q || req.query.query || "").trim().slice(0, 100);
    const filter = q
      ? {
          $or: [
            { name: new RegExp(escapeRegex(q), "i") },
            { category: new RegExp(escapeRegex(q), "i") },
            { description: new RegExp(escapeRegex(q), "i") },
          ],
        }
      : {};

    const docs = await Product.find(filter).select("name category description price -_id").sort({ name: 1 }).lean();
    const products = docs.map((p) => ({
      name: p.name,
      category: p.category || "",
      description: p.description || "",
      price: Number(p.price) || 0,
    }));

    res.json({ count: products.length, products });
  } catch (err) {
    console.error("[whatsapp-tools/catalog]", err);
    res.status(500).json({ message: "Failed to load medicine catalog." });
  }
});

// 2. Aggregated sample availability per medicine (strictly hides MR names, userIds, and exact unit counts)
router.get("/sample-availability", whatsappSecretGate(), async (req, res) => {
  try {
    const q = String(req.query.q || req.query.medicine || req.query.query || "").trim().slice(0, 100);
    const filter = q
      ? {
          $or: [
            { name: new RegExp(escapeRegex(q), "i") },
            { category: new RegExp(escapeRegex(q), "i") },
          ],
        }
      : {};

    const products = await Product.find(filter).select("_id name category").sort({ name: 1 }).lean();
    const productIds = products.map((p) => p._id);

    const stocks = productIds.length
      ? await SampleStock.find({ product: { $in: productIds } }).select("product quantity -_id").lean()
      : [];

    const totalsByProduct = new Map();
    for (const row of stocks) {
      const pid = String(row.product);
      const qty = Number(row.quantity);
      if (Number.isFinite(qty) && qty > 0) {
        totalsByProduct.set(pid, (totalsByProduct.get(pid) || 0) + qty);
      }
    }

    const threshold = lowStockThreshold();
    const items = products.map((p) => {
      const total = totalsByProduct.get(String(p._id)) || 0;
      const status = total <= 0 ? "Out of Stock" : total <= threshold ? "Limited Stock" : "In Stock";
      return {
        name: p.name,
        category: p.category || "",
        available: total > 0,
        status,
      };
    });

    res.json({ count: items.length, items });
  } catch (err) {
    console.error("[whatsapp-tools/sample-availability]", err);
    res.status(500).json({ message: "Failed to check sample availability." });
  }
});

// 3. Company-wide Monthly Medical Newsletter PDF (streams application/pdf for WAHA Core sendFile URL)
router.get("/newsletter-pdf", whatsappSecretGate({ allowQuery: true }), async (req, res) => {
  try {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const monthLabel = monthStart.toLocaleString("en-US", { month: "long", year: "numeric" });

    const [products, logs, stocks] = await Promise.all([
      Product.find().select("_id name category description price").sort({ name: 1 }).lean(),
      CallLog.find({
        visitDate: { $gte: monthStart, $lt: nextMonthStart },
        verification: { $ne: "Rejected" },
      })
        .select("contact samplesGiven -_id")
        .lean(),
      SampleStock.find().select("product quantity -_id").lean(),
    ]);

    let samplesDistributed = 0;
    const contactsReached = new Set();
    for (const log of logs) {
      if (log.contact) contactsReached.add(String(log.contact));
      for (const s of log.samplesGiven || []) {
        const qty = Number(s.quantity);
        if (Number.isFinite(qty) && qty > 0) samplesDistributed += qty;
      }
    }

    const stockedProductIds = new Set();
    for (const row of stocks) {
      const qty = Number(row.quantity);
      if (Number.isFinite(qty) && qty > 0 && row.product) {
        stockedProductIds.add(String(row.product));
      }
    }

    const categoryCounts = new Map();
    for (const p of products) {
      const cat = String(p.category || "").trim();
      if (!cat) continue;
      categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
    }
    const categories = [...categoryCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));

    const pdfBuffer = await buildNewsletterPdfBuffer({
      monthLabel,
      stats: {
        totalVisits: logs.length,
        samplesDistributed,
        uniqueContactsReached: contactsReached.size,
        totalProducts: products.length,
        inStockProducts: stockedProductIds.size,
      },
      categories,
      featuredProducts: products.slice(0, 18).map((p) => ({
        name: p.name,
        category: p.category || "",
        description: p.description || "",
        price: Number(p.price) || 0,
      })),
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="FieldForce-Newsletter.pdf"');
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Length", String(pdfBuffer.length));
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error("[whatsapp-tools/newsletter-pdf]", err);
    res.status(500).json({ message: "Failed to generate newsletter PDF." });
  }
});

export default router;

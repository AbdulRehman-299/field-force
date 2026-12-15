import React from "react";
import { Boxes, AlertTriangle, Info } from "lucide-react";
import { ProductAvatar } from "../ui.jsx";

const STATUS = {
  in_stock: { label: "In stock", cls: "badge-ok" },
  low: { label: "Low stock", cls: "badge-warn" },
  out: { label: "Out of stock", cls: "badge-bad" },
};
const ORDER = { out: 0, low: 1, in_stock: 2 };

export default function InventoryCard({ payload }) {
  const items = [...(payload?.items || [])].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.product.localeCompare(b.product));
  const t = payload?.totals || {};
  const team = !payload?.single;
  const hasExpiry = items.some((i) => i.expiry);

  return (
    <div className="ai-card">
      <div className="ai-card-head">
        <span className="ai-card-ico"><Boxes aria-hidden="true" /></span>
        <div>
          <strong>{payload?.title || "Sample stock"}</strong>
          <span>{payload?.scopeLabel}{t.totalUnits !== undefined ? ` • ${t.totalUnits} units` : ""}</span>
        </div>
      </div>

      <div className="ai-stats">
        <div><dt>In stock</dt><dd className="ok">{t.inStock ?? 0}</dd></div>
        <div><dt>Low (≤ {payload?.lowStockThreshold ?? 10})</dt><dd className="warn">{t.low ?? 0}</dd></div>
        <div><dt>Out of stock</dt><dd className="bad">{t.out ?? 0}</dd></div>
      </div>

      {payload?.alerts?.length > 0 && (
        <ul className="ai-alerts">
          {payload.alerts.map((a) => (
            <li key={a}><AlertTriangle aria-hidden="true" /> {a}</li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <div className="table-wrap ai-table">
          <table className="table">
            <thead>
              <tr>
                <th>Medicine</th>
                <th className="r">Available</th>
                <th>Status</th>
                {team && <th>Held by</th>}
                {hasExpiry && <th>Expiry</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.productId}>
                  <td>
                    <div className="who" style={{ gap: 10 }}>
                      <ProductAvatar product={{ name: i.product, imageUrl: i.imageUrl }} size="sm" />
                      <div>
                        <strong>{i.product}</strong>
                        {i.category && <div className="hint">{i.category}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="r"><strong>{i.quantity}</strong></td>
                  <td><span className={`badge badge-sq ${STATUS[i.status]?.cls}`}>{STATUS[i.status]?.label}</span></td>
                  {team && (
                    <td className="hint">
                      {(i.holders || []).filter((h) => h.quantity > 0).slice(0, 3).map((h) => `${h.name} ${h.quantity}`).join(" · ") || "—"}
                      {i.mrsOutOfStock > 0 && <div>{i.mrsOutOfStock} MR{i.mrsOutOfStock > 1 ? "s" : ""} without stock</div>}
                    </td>
                  )}
                  {hasExpiry && <td>{i.expiry || "—"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!payload?.expiryTracked && (
        <p className="hint ai-note"><Info aria-hidden="true" /> Batch numbers and expiry dates are not tracked in FieldForce yet, so only quantities are shown.</p>
      )}
    </div>
  );
}

import React from "react";
import { fmtMoney } from "../utils/format.js";
import { ProductWho } from "./ui.jsx";

const pctText = (p) => (p == null ? "—" : `${p}%`);

/** Plain-text sales breakdown for one representative: every product with price, target, sold, remaining. */
export default function SalesView({ data, showName = true }) {
  if (!data) return null;
  const { rows, totals, user } = data;
  return (
    <div>
      {showName && user && <p className="hint" style={{ marginBottom: 8 }}>{user.name}{user.territory ? ` · ${user.territory}` : ""} · {data.month}</p>}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Product</th><th className="r">Price</th><th className="r">Target packs</th><th className="r">Sold packs</th>
              <th className="r">Remaining packs</th><th className="r">Sales (Rs.)</th><th className="r">Target (Rs.)</th><th className="r">Done</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.product._id}>
                <td className="strong"><ProductWho product={r.product} nameClass="" /></td>
                <td className="r num">{fmtMoney(r.product.price)}</td>
                <td className="r num">{r.targetQty}</td>
                <td className="r num strong">{r.soldQty}</td>
                <td className="r num">{r.targetQty ? r.remainingQty : "—"}</td>
                <td className="r num strong">{fmtMoney(r.soldValue)}</td>
                <td className="r num">{fmtMoney(r.targetValue)}</td>
                <td className="r num">{pctText(r.percent)}</td>
              </tr>
            ))}
            <tr style={{ background: "var(--green-50, #f1faf6)" }}>
              <td className="strong">Total</td><td />
              <td className="r num strong">{totals.targetUnits}</td>
              <td className="r num strong">{totals.soldUnits}</td>
              <td className="r num strong">{totals.targetUnits ? Math.max(0, totals.targetUnits - totals.soldUnits) : "—"}</td>
              <td className="r num strong">{fmtMoney(totals.soldValue)}</td>
              <td className="r num strong">{fmtMoney(totals.targetValue)}</td>
              <td className="r num strong">{pctText(totals.percent)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <TotalLine totals={totals} />
    </div>
  );
}

/** The big closing line: sales done so far over total sales allotted. */
export function TotalLine({ totals }) {
  return (
    <div style={{ marginTop: 16, padding: "16px 18px", borderRadius: 12, background: "var(--green-50, #f1faf6)", border: "1px solid var(--green-200, #bfe6d6)" }}>
      <div className="muted" style={{ fontSize: 13 }}>Sales done up till now / total sales allotted</div>
      <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.25 }}>
        {fmtMoney(totals.soldValue)} <span style={{ fontWeight: 500 }}>/</span> {fmtMoney(totals.targetValue)}
        <span style={{ fontSize: 18, fontWeight: 700, marginLeft: 12, color: "var(--green-700, #087f5b)" }}>{pctText(totals.percent)}</span>
      </div>
      {totals.targetValue > 0 && <div className="muted" style={{ fontSize: 13 }}>Remaining: {fmtMoney(Math.max(0, totals.targetValue - totals.soldValue))}</div>}
    </div>
  );
}

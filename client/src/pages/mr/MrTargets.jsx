import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Target } from "lucide-react";
import api from "../../api/client.js";
import { PageHeader } from "../../components/ui.jsx";
import { fmtMoney } from "../../utils/format.js";

function Bar({ p }) {
  const w = Math.min(100, p || 0);
  return (
    <div style={{ height: 8, borderRadius: 99, background: "var(--green-100, #e7f5f0)" }}>
      <div style={{ width: `${w}%`, height: "100%", borderRadius: 99, background: "var(--green-600, #0c8f68)" }} />
    </div>
  );
}

export default function MrTargets() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const { data, isLoading } = useQuery({ queryKey: ["sales-mr", "me", month], queryFn: async () => (await api.get("/sales/mr", { params: { month } })).data });
  const rows = (data?.rows || []).filter((r) => r.targetQty > 0 || r.soldQty > 0);
  const t = data?.totals;

  return (
    <div className="page">
      <PageHeader title="My targets" subtitle="Packs your manager assigned for each product, and how much of it you have sold.">
        <input type="month" className="input" style={{ width: 170 }} value={month} onChange={(e) => setMonth(e.target.value || month)} aria-label="Month" />
      </PageHeader>

      {t && (
        <section className="card card-pad">
          <div className="muted" style={{ fontSize: 13 }}>Overall sales target</div>
          <div style={{ fontSize: 34, fontWeight: 800 }}>{t.percent == null ? "No target set" : `${t.percent}%`}</div>
          <p style={{ margin: "4px 0 10px" }}>{fmtMoney(t.soldValue)} of {fmtMoney(t.targetValue)}{t.targetValue > 0 ? ` · ${fmtMoney(t.remainingValue)} left to sell` : ""}</p>
          <Bar p={t.percent} />
          {t.targetVisits > 0 && <p className="hint" style={{ marginTop: 10 }}>Visit target: {t.visits} of {t.targetVisits}</p>}
        </section>
      )}

      <section className="card">
        <div className="card-head ruled"><h2 className="card-title"><Target aria-hidden="true" /> Product-wise targets</h2></div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>Product</th><th className="r">Target packs</th><th className="r">Sold</th><th className="r">Remaining</th><th style={{ width: 160 }}>Progress</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.product._id}>
                  <td data-label="Product"><div className="strong">{r.product.name}</div><div className="who-sub">{fmtMoney(r.product.price)} per pack</div></td>
                  <td data-label="Target packs" className="r num">{r.targetQty}</td>
                  <td data-label="Sold" className="r num strong">{r.soldQty}</td>
                  <td data-label="Remaining" className="r num">{r.targetQty ? r.remainingQty : "—"}</td>
                  <td data-label="Progress">{r.percent == null ? <span className="hint">No target</span> : <><div style={{ fontSize: 12.5, marginBottom: 4 }}>{r.percent}%</div><Bar p={r.percent} /></>}</td>
                </tr>
              ))}
              {!isLoading && rows.length === 0 && <tr><td colSpan={5} className="muted" style={{ padding: 20 }}>No targets have been assigned for this month yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

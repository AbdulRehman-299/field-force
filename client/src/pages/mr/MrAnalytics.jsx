import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../../api/client.js";
import SalesView from "../../components/SalesView.jsx";
import { PageHeader } from "../../components/ui.jsx";
import { fmtMoney } from "../../utils/format.js";

export default function MrAnalytics() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const { data, isLoading } = useQuery({ queryKey: ["sales-mr", "me", month], queryFn: async () => (await api.get("/sales/mr", { params: { month } })).data });
  const sold = (data?.rows || []).filter((r) => r.soldQty > 0);

  return (
    <div className="page">
      <PageHeader title="My analytics" subtitle="Your sales by product in packs and rupees, using each product's current price.">
        <input type="month" className="input" style={{ width: 170 }} value={month} onChange={(e) => setMonth(e.target.value || month)} aria-label="Month" />
      </PageHeader>
      {isLoading && <div className="card card-pad"><span className="skeleton" style={{ width: "60%", height: 18 }} /></div>}
      {data && (
        <>
          <section className="card card-pad">
            <h2 className="card-title">Sales this month</h2>
            <p style={{ margin: "6px 0 0" }}>
              {sold.length === 0
                ? "No sales recorded for this month yet."
                : sold.map((r) => `${r.product.name}: ${r.soldQty} packs (${fmtMoney(r.soldValue)})`).join(" · ")}
            </p>
            <p className="hint" style={{ marginTop: 8 }}>{data.totals.visits} visits{data.totals.targetVisits ? ` of ${data.totals.targetVisits} targeted` : ""} this month.</p>
          </section>
          <section className="card card-pad"><SalesView data={data} showName={false} /></section>
        </>
      )}
    </div>
  );
}

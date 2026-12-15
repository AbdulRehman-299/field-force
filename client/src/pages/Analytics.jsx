import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, Users, Package, MapPin, Wallet } from "lucide-react";
import api from "../api/client.js";
import Modal from "../components/Modal.jsx";
import SalesView, { TotalLine } from "../components/SalesView.jsx";
import { PageHeader, RowSkeleton, ProductWho } from "../components/ui.jsx";
import { fmtMoney } from "../utils/format.js";

const thisMonth = () => new Date().toISOString().slice(0, 7);
const pctText = (p) => (p == null ? "—" : `${p}%`);

function Section({ icon: Icon, title, sub, children }) {
  return (
    <section className="card">
      <div className="card-head ruled"><div><h2 className="card-title"><Icon aria-hidden="true" /> {title}</h2>{sub && <p className="card-sub">{sub}</p>}</div></div>
      <div className="table-wrap">{children}</div>
    </section>
  );
}

function ViewBtn({ onClick, label }) {
  return <button type="button" className="btn btn-icon btn-neutral" aria-label={label} title="View" onClick={onClick}><Eye aria-hidden="true" /></button>;
}

function MrModal({ user, month, onClose }) {
  const { data } = useQuery({ queryKey: ["sales-mr", user._id, month], queryFn: async () => (await api.get("/sales/mr", { params: { user: user._id, month } })).data });
  return (
    <Modal open onClose={onClose} title={`${user.name} — sales`} icon={Users} wide>
      {data ? <SalesView data={data} /> : <p className="hint">Loading…</p>}
    </Modal>
  );
}

export default function Analytics() {
  const [month, setMonth] = useState(thisMonth());
  const [mr, setMr] = useState(null);
  const [prod, setProd] = useState(null);
  const [terr, setTerr] = useState(null);
  const { data, isLoading } = useQuery({ queryKey: ["sales-overview", month], queryFn: async () => (await api.get("/sales/overview", { params: { month } })).data });
  const t = data?.totals;

  return (
    <div className="page">
      <PageHeader title="Analytics" subtitle="Sales in packs and rupees. Values always use each product's current price.">
        <input type="month" className="input" style={{ width: 170 }} value={month} onChange={(e) => setMonth(e.target.value || month)} aria-label="Month" />
      </PageHeader>

      {t && <TotalLine totals={t} />}
      {t && <p className="hint">{t.soldUnits} packs sold of {t.targetUnits} allotted · {t.visits} visits this month</p>}

      <Section icon={Users} title="Sales by representative" sub="Click the eye to see every product for that representative.">
        <table className="table stack-sm">
          <thead><tr><th>Representative</th><th className="r">Sales (Rs.)</th><th className="r">Allotted (Rs.)</th><th className="r">Done</th><th className="r">Visits</th><th className="r">View</th></tr></thead>
          <tbody>
            {isLoading && <RowSkeleton colSpan={6} />}
            {(data?.byMr || []).map((r) => (
              <tr key={r.user._id}>
                <td data-label="Representative"><div className="strong">{r.user.name}</div><div className="who-sub">{r.user.territory}</div></td>
                <td data-label="Sales" className="r num strong">{fmtMoney(r.soldValue)}</td>
                <td data-label="Allotted" className="r num">{fmtMoney(r.targetValue)}</td>
                <td data-label="Done" className="r num strong">{pctText(r.percent)}</td>
                <td data-label="Visits" className="r num">{r.visits}</td>
                <td className="r act"><ViewBtn label={`View ${r.user.name}`} onClick={() => setMr(r.user)} /></td>
              </tr>
            ))}
            {!isLoading && (data?.byMr || []).length === 0 && <tr><td colSpan={6} className="muted" style={{ padding: 18 }}>No representatives to show.</td></tr>}
          </tbody>
        </table>
      </Section>

      <Section icon={Package} title="Sales by product" sub="All representatives together. Click the eye to see who sold it.">
        <table className="table stack-sm">
          <thead><tr><th>Product</th><th className="r">Price</th><th className="r">Packs sold</th><th className="r">Packs allotted</th><th className="r">Sales (Rs.)</th><th className="r">Done</th><th className="r">View</th></tr></thead>
          <tbody>
            {isLoading && <RowSkeleton colSpan={7} />}
            {(data?.byProduct || []).map((p) => (
              <tr key={p.product._id}>
                <td data-label="Product" className="strong"><ProductWho product={p.product} nameClass="" /></td>
                <td data-label="Price" className="r num">{fmtMoney(p.product.price)}</td>
                <td data-label="Packs sold" className="r num strong">{p.units}</td>
                <td data-label="Packs allotted" className="r num">{p.targetUnits}</td>
                <td data-label="Sales" className="r num strong">{fmtMoney(p.value)}</td>
                <td data-label="Done" className="r num">{pctText(p.percent)}</td>
                <td className="r act"><ViewBtn label={`View ${p.product.name}`} onClick={() => setProd(p)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section icon={MapPin} title="Sales by territory" sub="Based on where each visit took place.">
        <table className="table stack-sm">
          <thead><tr><th>Territory</th><th className="r">Packs sold</th><th className="r">Sales (Rs.)</th><th className="r">View</th></tr></thead>
          <tbody>
            {(data?.byTerritory || []).map((x) => (
              <tr key={x.territory}>
                <td data-label="Territory" className="strong">{x.territory}</td>
                <td data-label="Packs sold" className="r num">{x.units}</td>
                <td data-label="Sales" className="r num strong">{fmtMoney(x.value)}</td>
                <td className="r act"><ViewBtn label={`View ${x.territory}`} onClick={() => setTerr(x)} /></td>
              </tr>
            ))}
            {!isLoading && (data?.byTerritory || []).length === 0 && <tr><td colSpan={4} className="muted" style={{ padding: 18 }}>No sales recorded this month.</td></tr>}
          </tbody>
        </table>
      </Section>

      <Section icon={Wallet} title="Expenses by month" sub="Pending and approved claims, last six months.">
        <table className="table stack-sm">
          <thead><tr><th>Month</th><th className="r">Claimed (Rs.)</th></tr></thead>
          <tbody>
            {(data?.expensesByMonth || []).map((e) => (
              <tr key={e.key}><td data-label="Month" className="strong">{e.label}</td><td data-label="Claimed" className="r num">{fmtMoney(e.amount)}</td></tr>
            ))}
          </tbody>
        </table>
      </Section>

      {mr && <MrModal user={mr} month={month} onClose={() => setMr(null)} />}

      <Modal open={!!prod} onClose={() => setProd(null)} title={`${prod?.product.name || ""} — by representative`} icon={Package}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Representative</th><th className="r">Allotted packs</th><th className="r">Sold packs</th><th className="r">Sales (Rs.)</th></tr></thead>
            <tbody>
              {(prod?.byMr || []).map((m) => (
                <tr key={m.user._id}><td className="strong">{m.user.name}</td><td className="r num">{m.targetUnits}</td><td className="r num strong">{m.units}</td><td className="r num">{fmtMoney(m.value)}</td></tr>
              ))}
              {prod && prod.byMr.length === 0 && <tr><td colSpan={4} className="muted" style={{ padding: 16 }}>No sales or targets for this product this month.</td></tr>}
            </tbody>
          </table>
        </div>
        {prod && <p style={{ marginTop: 12, fontWeight: 700 }}>Total: {prod.units} packs · {fmtMoney(prod.value)}</p>}
      </Modal>

      <Modal open={!!terr} onClose={() => setTerr(null)} title={`${terr?.territory || ""} — by representative`} icon={MapPin}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Representative</th><th className="r">Packs sold</th><th className="r">Sales (Rs.)</th></tr></thead>
            <tbody>
              {(terr?.byMr || []).map((m, i) => (
                <tr key={i}><td className="strong">{m.user}</td><td className="r num">{m.units}</td><td className="r num strong">{fmtMoney(m.value)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {terr && <p style={{ marginTop: 12, fontWeight: 700 }}>Total: {terr.units} packs · {fmtMoney(terr.value)}</p>}
      </Modal>
    </div>
  );
}

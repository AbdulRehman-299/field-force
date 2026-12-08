import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Target as TargetIcon, Package, Loader2 } from "lucide-react";
import api from "../../api/client.js";
import { PageHeader, RowSkeleton, TableEmpty } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtMonth } from "../../utils/format.js";

const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

function Bar({ value, total }) {
  const p = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div style={{ minWidth: 120 }}>
      <div style={{ fontSize: 12.5 }}>{value} / {total || "—"}{total > 0 && ` (${p}%)`}</div>
      <div style={{ height: 6, borderRadius: 99, background: "var(--green-100, #e7f5f0)", marginTop: 4 }}>
        <div style={{ width: `${p}%`, height: "100%", borderRadius: 99, background: "var(--green-600, #0c8f68)" }} />
      </div>
    </div>
  );
}

function TargetsTab() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [month, setMonth] = useState(thisMonth());
  const [edits, setEdits] = useState({});
  const { data, isLoading } = useQuery({ queryKey: ["targets", month], queryFn: async () => (await api.get("/targets", { params: { month } })).data });
  useEffect(() => setEdits({}), [month]);
  const save = useMutation({
    mutationFn: (p) => api.put("/targets", p),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["targets"] }); queryClient.invalidateQueries({ queryKey: ["targets-mine"] }); toast.success("Target saved."); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows = data?.rows || [];
  const val = (r, k, base) => edits[r.user._id]?.[k] ?? base;

  return (
    <section className="card">
      <div className="toolbar">
        <div className="field" style={{ margin: 0 }}>
          <label className="label" htmlFor="t-month">Month</label>
          <input id="t-month" className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <span className="spacer">{fmtMonth(month)}</span>
      </div>
      <div className="table-wrap">
        <table className="table stack-sm">
          <thead><tr><th>Representative</th><th>Visit target</th><th>Visits done</th><th>Unit target</th><th>Units sold</th><th className="r">Action</th></tr></thead>
          <tbody>
            {isLoading && <RowSkeleton colSpan={6} />}
            {rows.map((r) => (
              <tr key={r.user._id}>
                <td data-label="Representative"><div className="strong">{r.user.name}</div><div className="who-sub">{r.user.territory}</div></td>
                <td data-label="Visit target"><input className="input" type="number" min="0" style={{ width: 90 }} aria-label={`Visit target for ${r.user.name}`} value={val(r, "visits", r.targetVisits)} onChange={(e) => setEdits((x) => ({ ...x, [r.user._id]: { ...x[r.user._id], visits: e.target.value } }))} /></td>
                <td data-label="Visits done"><Bar value={r.achievedVisits} total={Number(val(r, "visits", r.targetVisits))} /></td>
                <td data-label="Unit target"><input className="input" type="number" min="0" style={{ width: 90 }} aria-label={`Unit target for ${r.user.name}`} value={val(r, "units", r.targetUnits)} onChange={(e) => setEdits((x) => ({ ...x, [r.user._id]: { ...x[r.user._id], units: e.target.value } }))} /></td>
                <td data-label="Units sold"><Bar value={r.achievedUnits} total={Number(val(r, "units", r.targetUnits))} /></td>
                <td className="r act">
                  <button type="button" className="btn btn-sm btn-primary" disabled={!edits[r.user._id] || save.isPending} onClick={() => save.mutate({ user: r.user._id, month, visits: val(r, "visits", r.targetVisits), units: val(r, "units", r.targetUnits) })}>Save</button>
                </td>
              </tr>
            ))}
            {!isLoading && rows.length === 0 && <TableEmpty colSpan={6} icon={TargetIcon} title="No representatives" text="Targets appear once representatives are assigned." />}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StockTab() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: stock = [], isLoading } = useQuery({ queryKey: ["stock"], queryFn: async () => (await api.get("/stock")).data });
  const { data: products = [] } = useQuery({ queryKey: ["products"], queryFn: async () => (await api.get("/products")).data });
  const { data: users = [] } = useQuery({ queryKey: ["stock-users"], queryFn: async () => (await api.get("/users")).data });
  const reps = users.filter((u) => u.role === "MR");
  const [form, setForm] = useState({ user: "", product: "", quantity: "" });
  const save = useMutation({
    mutationFn: (p) => api.put("/stock", p),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["stock"] }); queryClient.invalidateQueries({ queryKey: ["stock-mine"] }); toast.success("Stock updated."); setForm({ ...form, quantity: "" }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="stack" style={{ gap: 20 }}>
      <section className="card card-pad">
        <h2 className="card-title"><Package aria-hidden="true" /> Allocate samples</h2>
        <p className="card-sub">Sets the quantity a representative currently holds. Samples given on visits are deducted automatically.</p>
        <form className="form-grid" style={{ marginTop: 12, alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); save.mutate({ ...form, quantity: Number(form.quantity) }); }}>
          <div className="field"><label className="label" htmlFor="st-user">Representative</label>
            <select id="st-user" className="select" required value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })}><option value="">Select…</option>{reps.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select></div>
          <div className="field"><label className="label" htmlFor="st-prod">Product</label>
            <select id="st-prod" className="select" required value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })}><option value="">Select…</option>{products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></div>
          <div className="field"><label className="label" htmlFor="st-qty">Quantity held</label>
            <input id="st-qty" className="input" type="number" min="0" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>{save.isPending && <Loader2 className="spin" aria-hidden="true" />} Save</button>
        </form>
      </section>
      <section className="card">
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>Representative</th><th>Product</th><th>In stock</th></tr></thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={3} />}
              {stock.map((s) => (
                <tr key={s._id}>
                  <td data-label="Representative" className="strong">{s.user?.name}</td>
                  <td data-label="Product">{s.product?.name}</td>
                  <td data-label="In stock" className="num"><strong>{s.quantity}</strong>{s.quantity <= 5 && <span className="badge badge-warn" style={{ marginLeft: 8 }}>Low</span>}</td>
                </tr>
              ))}
              {!isLoading && stock.length === 0 && <TableEmpty colSpan={3} icon={Package} title="No stock allocated" text="Allocate samples to a representative using the form above." />}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function TargetsStock() {
  const [tab, setTab] = useState("targets");
  return (
    <div className="page">
      <PageHeader title="Targets and stock" subtitle="Monthly targets against achievement, and sample stock held by each representative." />
      <div className="tabs" role="tablist" style={{ padding: "0 4px" }}>
        <button type="button" role="tab" aria-selected={tab === "targets"} className="tab" onClick={() => setTab("targets")}><TargetIcon aria-hidden="true" /> Targets</button>
        <button type="button" role="tab" aria-selected={tab === "stock"} className="tab" onClick={() => setTab("stock")}><Package aria-hidden="true" /> Sample stock</button>
      </div>
      {tab === "targets" ? <TargetsTab /> : <StockTab />}
    </div>
  );
}

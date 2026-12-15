import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Target as TargetIcon, Package, Loader2, ChevronRight } from "lucide-react";
import api from "../../api/client.js";
import Modal from "../../components/Modal.jsx";
import { PageHeader, RowSkeleton, TableEmpty, ProductWho } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtMoney, fmtMonth } from "../../utils/format.js";

const thisMonth = () => new Date().toISOString().slice(0, 7);

function AssignModal({ row, month, products, onClose }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const existing = new Map((row.products || []).map((p) => [String(p.product._id), p.quantity]));
  const [qty, setQty] = useState(() => Object.fromEntries(products.map((p) => [p._id, String(existing.get(String(p._id)) ?? "")])));
  const [visits, setVisits] = useState(row.targetVisits ? String(row.targetVisits) : "");
  const save = useMutation({
    mutationFn: () => api.put("/targets", { user: row.user._id, month, visits, products: products.map((p) => ({ product: p._id, quantity: Number(qty[p._id]) || 0 })) }),
    onSuccess: () => {
      for (const k of ["targets", "targets-mine", "sales-overview", "sales-mr"]) queryClient.invalidateQueries({ queryKey: [k] });
      toast.success("Targets saved.");
      onClose();
    },
  });
  const lines = products.map((p) => ({ p, q: Number(qty[p._id]) || 0 }));
  const totalPacks = lines.reduce((a, l) => a + l.q, 0);
  const totalValue = lines.reduce((a, l) => a + l.q * (l.p.price || 0), 0);

  return (
    <Modal open onClose={onClose} title={`Assign targets — ${row.user.name}`} icon={TargetIcon} wide>
      <p className="hint" style={{ marginBottom: 10 }}>{fmtMonth(month)}. Enter how many packs of each product should be sold. Each line is multiplied by the pack price.</p>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Product</th><th className="r">Price / pack</th><th className="r" style={{ width: 130 }}>Packs to sell</th><th className="r">Value</th></tr></thead>
          <tbody>
            {lines.map(({ p, q }) => (
              <tr key={p._id}>
                <td className="strong"><ProductWho product={p} nameClass="" /></td>
                <td className="r num">{fmtMoney(p.price)}</td>
                <td className="r"><input className="input" type="number" min="0" step="1" inputMode="numeric" style={{ width: 110 }} aria-label={`Packs of ${p.name}`} value={qty[p._id]} onChange={(e) => setQty({ ...qty, [p._id]: e.target.value })} placeholder="0" /></td>
                <td className="r num strong">{fmtMoney(q * (p.price || 0))}</td>
              </tr>
            ))}
            <tr style={{ background: "var(--green-50, #f1faf6)" }}>
              <td className="strong">Total</td><td />
              <td className="r num strong">{totalPacks}</td>
              <td className="r num strong">{fmtMoney(totalValue)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="field" style={{ marginTop: 12, maxWidth: 220 }}>
        <label className="label" htmlFor="tg-visits">Visit target <span className="opt">(optional)</span></label>
        <input id="tg-visits" className="input" type="number" min="0" value={visits} onChange={(e) => setVisits(e.target.value)} />
      </div>
      <p style={{ marginTop: 12, fontSize: 18, fontWeight: 800 }}>Total sales target: {fmtMoney(totalValue)}</p>
      {save.isError && <div className="alert alert-error" role="alert"><span>{errMsg(save.error)}</span></div>}
      <div className="modal-foot" style={{ marginTop: 12 }}>
        <button type="button" className="btn btn-neutral" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="spin" aria-hidden="true" />} Save targets</button>
      </div>
    </Modal>
  );
}

function TargetsTab() {
  const [month, setMonth] = useState(thisMonth());
  const [open, setOpen] = useState(null);
  const { data, isLoading } = useQuery({ queryKey: ["targets", month], queryFn: async () => (await api.get("/targets", { params: { month } })).data });
  const { data: products = [] } = useQuery({ queryKey: ["products"], queryFn: async () => (await api.get("/products")).data });
  const rows = data?.rows || [];
  return (
    <section className="card">
      <div className="toolbar">
        <div className="field" style={{ margin: 0 }}>
          <label className="label" htmlFor="t-month">Month</label>
          <input id="t-month" className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value || month)} />
        </div>
      </div>
      <div className="table-wrap">
        <table className="table stack-sm">
          <thead><tr><th>Representative</th><th className="r">Total target</th><th className="r">Sold so far</th><th className="r">Done</th><th className="r">Action</th></tr></thead>
          <tbody>
            {isLoading && <RowSkeleton colSpan={5} />}
            {rows.map((r) => (
              <tr key={r.user._id}>
                <td data-label="Representative"><div className="strong">{r.user.name}</div><div className="who-sub">{r.user.territory}</div></td>
                <td data-label="Total target" className="r num">{r.targetValue ? fmtMoney(r.targetValue) : "Not set"}</td>
                <td data-label="Sold so far" className="r num">{fmtMoney(r.achievedValue)}</td>
                <td data-label="Done" className="r num strong">{r.percent == null ? "—" : `${r.percent}%`}</td>
                <td className="r act"><button type="button" className="btn btn-sm btn-primary" onClick={() => setOpen(r)}>Assign targets <ChevronRight aria-hidden="true" /></button></td>
              </tr>
            ))}
            {!isLoading && rows.length === 0 && <TableEmpty colSpan={5} icon={TargetIcon} title="No representatives" text="Targets appear once representatives are assigned." />}
          </tbody>
        </table>
      </div>
      {open && <AssignModal key={open.user._id + month} row={open} month={month} products={products} onClose={() => setOpen(null)} />}
    </section>
  );
}

function StockTab() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: stock = [], isLoading } = useQuery({ queryKey: ["stock"], queryFn: async () => (await api.get("/stock")).data });
  const { data: products = [] } = useQuery({ queryKey: ["products"], queryFn: async () => (await api.get("/products")).data });
  const { data: users = [] } = useQuery({ queryKey: ["stock-users"], queryFn: async () => (await api.get("/users")).data });
  const reps = users.filter((u) => u.role === "MR" && u.isActive !== false);
  const [mr, setMr] = useState("");
  const [qty, setQty] = useState({});

  useEffect(() => {
    if (!mr) return setQty({});
    const mine = stock.filter((s) => String(s.user?._id) === mr);
    setQty(Object.fromEntries(products.map((p) => [p._id, String(mine.find((s) => String(s.product?._id) === String(p._id))?.quantity ?? 0)])));
  }, [mr, stock, products]);

  const save = useMutation({
    mutationFn: () => api.put("/stock/bulk", { user: mr, items: products.map((p) => ({ product: p._id, quantity: Number(qty[p._id]) || 0 })) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stock"] });
      queryClient.invalidateQueries({ queryKey: ["stock-mine"] });
      toast.success("Samples allocated.");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="stack" style={{ gap: 20 }}>
      <section className="card">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title"><Package aria-hidden="true" /> Allocate samples</h2>
            <p className="card-sub">Choose a representative, then set how many samples of each product they hold. They cannot give more than this.</p>
          </div>
        </div>
        <div className="card-pad">
          <div className="field" style={{ maxWidth: 320 }}>
            <label className="label" htmlFor="st-user">Representative</label>
            <select id="st-user" className="select" value={mr} onChange={(e) => setMr(e.target.value)}>
              <option value="">Select…</option>
              {reps.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
            </select>
          </div>
          {mr && (
            <>
              <div className="table-wrap" style={{ marginTop: 12 }}>
                <table className="table">
                  <thead><tr><th>Product</th><th>Category</th><th className="r" style={{ width: 150 }}>Samples held</th></tr></thead>
                  <tbody>
                    {products.map((p) => (
                      <tr key={p._id}>
                        <td className="strong"><ProductWho product={p} nameClass="" /></td>
                        <td>{p.category || "—"}</td>
                        <td className="r"><input className="input" type="number" min="0" step="1" style={{ width: 120 }} aria-label={`Samples of ${p.name}`} value={qty[p._id] ?? "0"} onChange={(e) => setQty({ ...qty, [p._id]: e.target.value })} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="spin" aria-hidden="true" />} Save allocation</button>
              </div>
            </>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-head ruled"><h2 className="card-title">Current stock with all representatives</h2></div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>Representative</th><th>Product</th><th className="r">In stock</th></tr></thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={3} />}
              {stock.filter((s) => s.quantity > 0 || true).map((s) => (
                <tr key={s._id}>
                  <td data-label="Representative" className="strong">{s.user?.name}</td>
                  <td data-label="Product"><ProductWho product={s.product} nameClass="" /></td>
                  <td data-label="In stock" className="r num"><strong>{s.quantity}</strong>{s.quantity <= 5 && <span className="badge badge-warn" style={{ marginLeft: 8 }}>Low</span>}</td>
                </tr>
              ))}
              {!isLoading && stock.length === 0 && <TableEmpty colSpan={3} icon={Package} title="No stock allocated" text="Pick a representative above and allocate samples." />}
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
      <PageHeader title="Targets and samples" subtitle="Assign product-wise monthly targets and allocate samples product by product." />
      <div className="tabs" role="tablist" style={{ padding: "0 4px" }}>
        <button type="button" role="tab" aria-selected={tab === "targets"} className="tab" onClick={() => setTab("targets")}><TargetIcon aria-hidden="true" /> Targets</button>
        <button type="button" role="tab" aria-selected={tab === "stock"} className="tab" onClick={() => setTab("stock")}><Package aria-hidden="true" /> Sample stock</button>
      </div>
      {tab === "targets" ? <TargetsTab /> : <StockTab />}
    </div>
  );
}

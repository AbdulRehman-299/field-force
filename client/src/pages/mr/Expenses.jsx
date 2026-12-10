import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Loader2, Receipt, AlertTriangle, Clock, CheckCircle2, Wallet, Camera, Image as ImageIcon } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import Modal from "../../components/Modal.jsx";
import KpiCard from "../../components/KpiCard.jsx";
import { PageHeader, TableEmpty, RowSkeleton } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtCsvDate, fmtDate, fmtMoney } from "../../utils/format.js";
import { enqueue, isNetworkError } from "../../utils/offlineQueue.js";

const blankForm = () => ({ date: fmtCsvDate(new Date()), category: "Travel", amount: "", description: "", distanceKm: "", receiptImage: "" });

// Shrinks a photo to a small JPEG data URL so it is cheap to store and upload.
function compressImage(file, maxSide = 1200, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("This file is not a valid image."));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function Expenses() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(blankForm());

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["expenses"],
    queryFn: async () => (await api.get("/expenses")).data,
  });

  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: async () => (await api.get("/settings")).data });
  const [imgError, setImgError] = useState("");
  const limit = Number(settings?.expenseLimits?.[form.category]) || 0;
  const rate = Number(settings?.ratePerKm) || 0;
  const kmAmount = form.distanceKm && rate ? Math.round(Number(form.distanceKm) * rate) : 0;

  async function onPickReceipt(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setImgError("");
    if (!file) return;
    try {
      setForm((f) => ({ ...f, receiptImage: "" }));
      const data = await compressImage(file);
      setForm((f) => ({ ...f, receiptImage: data }));
    } catch (err) {
      setImgError(err.message);
    }
  }

  const createExpense = useMutation({
    mutationFn: (payload) => api.post("/expenses", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-mr"] });
      setModalOpen(false);
      setForm(blankForm());
    },
  });

  function submit(e) {
    e.preventDefault();
    const payload = { ...form, amount: form.amount === "" ? 0 : Number(form.amount), distanceKm: form.distanceKm === "" ? null : Number(form.distanceKm) };
    createExpense.mutate(payload, {
      onSuccess: () => toast.success("Expense claim submitted."),
      onError: (err) => {
        // Receipt photos are not queued offline (too large); plain claims are.
        if (isNetworkError(err) && !payload.receiptImage) {
          enqueue({ url: "/expenses", payload });
          setModalOpen(false);
          setForm(blankForm());
          toast.success("You are offline. The claim is saved and will sync when you are back online.");
        }
      },
    });
  }

  const sum = (status) => expenses.filter((e) => e.status === status).reduce((s, e) => s + e.amount, 0);
  const totalPending = sum("Pending");

  return (
    <div className="page">
      <PageHeader title="Expenses" subtitle="Submit and track your expense claims.">
        <button type="button" onClick={() => { createExpense.reset(); setModalOpen(true); }} className="btn btn-primary">
          <Plus aria-hidden="true" /> New claim
        </button>
      </PageHeader>

      <div className="grid grid-3">
        <KpiCard label="Pending total" value={fmtMoney(totalPending)} sub="Awaiting approval" tone={totalPending ? "warn" : undefined} Icon={Clock} loading={isLoading} />
        <KpiCard label="Approved total" value={fmtMoney(sum("Approved"))} sub="Cleared for reimbursement" Icon={CheckCircle2} loading={isLoading} />
        <KpiCard label="Total claims" value={expenses.length} sub="All time" Icon={Wallet} loading={isLoading} />
      </div>

      <section className="card" aria-labelledby="claims-title">
        <div className="card-head ruled">
          <h2 className="card-title" id="claims-title"><Receipt aria-hidden="true" /> My claims</h2>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th><th>Status</th></tr>
            </thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={5} />}
              {expenses.map((exp) => (
                <tr key={exp._id}>
                  <td data-label="Date" className="num">{fmtDate(exp.date)}</td>
                  <td data-label="Category" className="strong">{exp.category}</td>
                  <td data-label="Description" className="muted" style={{ maxWidth: 320 }}>{exp.description || "—"}</td>
                  <td data-label="Amount" className="strong num">{fmtMoney(exp.amount)}{exp.overLimit && <span className="badge badge-warn" style={{ marginLeft: 6 }}>Over limit</span>}</td>
                  <td data-label="Status"><StatusChip status={exp.status} /></td>
                </tr>
              ))}
              {!isLoading && expenses.length === 0 && (
                <TableEmpty colSpan={5} icon={Receipt} title="No expense claims yet" text="Submit a claim for travel, fuel or food and track its approval here.">
                  <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}><Plus aria-hidden="true" /> New claim</button>
                </TableEmpty>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New expense claim" icon={Receipt}>
        <form onSubmit={submit} className="form-stack">
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="exp-date">Date</label>
              <input id="exp-date" className="input" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="field">
              <label className="label" htmlFor="exp-cat">Category</label>
              <select id="exp-cat" className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option>Travel</option><option>Fuel</option><option>Food</option><option>Other</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="exp-amt">Amount (Rs.)</label>
            <input id="exp-amt" className="input" type="number" required={!kmAmount} min="0" inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder={kmAmount ? String(kmAmount) : "0"} />
            {limit > 0 && <p className="hint" style={{ margin: "4px 0 0", fontSize: 12 }}>{form.category} limit: {fmtMoney(limit)}. Claims above it are marked for the manager.</p>}
          </div>
          {(form.category === "Travel" || form.category === "Fuel") && (
            <div className="field">
              <label className="label" htmlFor="exp-km">Distance (km) <span className="opt">(optional)</span></label>
              <input id="exp-km" className="input" type="number" min="0" step="0.1" inputMode="decimal" value={form.distanceKm} onChange={(e) => setForm({ ...form, distanceKm: e.target.value })} placeholder="0" />
              {kmAmount > 0 && (
                <p className="hint" style={{ margin: "4px 0 0", fontSize: 12 }}>
                  At Rs. {rate}/km this is {fmtMoney(kmAmount)}.{" "}
                  <button type="button" className="link" style={{ textDecoration: "underline" }} onClick={() => setForm({ ...form, amount: String(kmAmount) })}>Use this amount</button>
                </p>
              )}
            </div>
          )}
          <div className="field">
            <span className="label">Receipt photo <span className="opt">(optional)</span></span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <label className="btn btn-neutral" style={{ cursor: "pointer" }}>
                <Camera aria-hidden="true" /> Take photo
                <input id="exp-cam" type="file" accept="image/*" capture="environment" onChange={onPickReceipt} style={{ display: "none" }} />
              </label>
              <label className="btn btn-neutral" style={{ cursor: "pointer" }}>
                <ImageIcon aria-hidden="true" /> Choose from gallery
                <input id="exp-rcpt" type="file" accept="image/*" onChange={onPickReceipt} style={{ display: "none" }} />
              </label>
              {form.receiptImage && <button type="button" className="btn btn-neutral" onClick={() => setForm((f) => ({ ...f, receiptImage: "" }))}>Remove</button>}
            </div>
            {imgError && <p style={{ color: "var(--red-600, #c92a2a)", fontSize: 12, margin: "4px 0 0" }}>{imgError}</p>}
            {form.receiptImage && <img src={form.receiptImage} alt="Receipt preview" style={{ marginTop: 8, maxHeight: 140, borderRadius: 8, border: "1px solid var(--line, #dde)" }} />}
          </div>
          <div className="field">
            <label className="label" htmlFor="exp-desc">Description <span className="opt">(optional)</span></label>
            <textarea id="exp-desc" className="textarea" rows="3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What was this expense for?" />
          </div>
          {createExpense.isError && <div className="alert alert-error" role="alert"><AlertTriangle aria-hidden="true" /><span>{errMsg(createExpense.error)}</span></div>}
          <div className="modal-foot" style={{ marginTop: 4 }}>
            <button type="button" className="btn btn-neutral" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={createExpense.isPending} className="btn btn-primary">
              {createExpense.isPending && <Loader2 className="spin" aria-hidden="true" />}
              {createExpense.isPending ? "Submitting…" : "Submit claim"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

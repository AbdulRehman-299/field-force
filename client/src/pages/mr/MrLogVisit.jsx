import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  FileText,
  Loader2,
  MessageSquare,
  Stethoscope,
} from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { EmptyState, PageHeader, ProductAvatar } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtDate, fmtMonth } from "../../utils/format.js";
import { enqueue, isNetworkError } from "../../utils/offlineQueue.js";

// Captures the rep's position without any UI; resolves null if unavailable or denied.
function getPositionQuietly() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  });
}

export default function MrLogVisit() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const contactId = searchParams.get("contactId") || "";
  const unplannedMode = searchParams.get("unplanned") === "1";
  const planId = searchParams.get("planId") || "";
  const entryId = searchParams.get("entryId") || "";

  const [selectedProducts, setSelectedProducts] = useState([]);
  const [notes, setNotes] = useState("");
  const [quantities, setQuantities] = useState({});
  const [samples, setSamples] = useState({});

  // Draft: notes and quantities survive an accidental refresh or leaving the page.
  const draftKey = contactId ? `ff_visit_draft_${contactId}_${planId}` : null;
  const [draftLoaded, setDraftLoaded] = useState(false);
  useEffect(() => {
    setDraftLoaded(false);
    if (!draftKey) return;
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || "null");
      if (d) {
        setSelectedProducts(d.selectedProducts || []);
        setNotes(d.notes || "");
        setQuantities(d.quantities || {});
        setSamples(d.samples || {});
      }
    } catch {
      // ignore corrupt draft
    }
    setDraftLoaded(true);
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || !draftLoaded) return;
    try {
      const empty = !notes && selectedProducts.length === 0;
      if (empty) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, JSON.stringify({ selectedProducts, notes, quantities, samples }));
    } catch {
      // storage unavailable
    }
  }, [draftKey, draftLoaded, selectedProducts, notes, quantities, samples]);

  const { data: myStock = [] } = useQuery({ queryKey: ["stock-mine"], queryFn: async () => (await api.get("/stock/mine")).data });
  const { data: allContacts = [] } = useQuery({ queryKey: ["contacts-all"], queryFn: async () => (await api.get("/contacts")).data, enabled: unplannedMode && !contactId });
  const stockOf = (pid) => myStock.find((s) => String(s.product?._id) === String(pid))?.quantity ?? 0;
  const overStock = selectedProducts.filter((id) => (Number(samples[id]) || 0) > stockOf(id));

  const { data: contactData, isLoading: cLoading, isError: cError, error: cErr } = useQuery({
    queryKey: ["contact-detail", contactId],
    queryFn: async () => (await api.get(`/contacts/${contactId}`)).data,
    enabled: !!contactId,
  });

  const { data: plan } = useQuery({
    queryKey: ["tourplan", planId],
    queryFn: async () => (await api.get(`/tourplans/${planId}`)).data,
    enabled: !!planId,
  });

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: async () => (await api.get("/products")).data,
  });

  const contact = contactData?.contact;
  const matchedEntry = plan?.entries?.find(
    (e) => (entryId && String(e._id) === entryId) || String(e.contact?._id || e.contact) === contactId
  );

  const logVisit = useMutation({
    mutationFn: async (payload) => {
      const coords = await getPositionQuietly();
      const body = { ...payload, ...(coords || {}) };
      try {
        return await api.post("/calllogs", body);
      } catch (err) {
        if (isNetworkError(err)) {
          enqueue({ url: "/calllogs", payload: { ...body, visitDate: new Date().toISOString() } });
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: async (res) => {
      if (draftKey) { try { localStorage.removeItem(draftKey); } catch { /* ignore */ } }
      if (res.queued) {
        toast.success("You are offline. The visit is saved and will be submitted when you are back online.");
        navigate("/mr", { replace: true });
        return;
      }
      if (plan?._id) {
        const updatedEntries = (plan.entries || []).map((e) => {
          const isMatch =
            (entryId && String(e._id) === entryId) ||
            String(e.contact?._id || e.contact) === contactId;
          return isMatch
            ? { ...e, contact: e.contact?._id || e.contact, visited: true }
            : { ...e, contact: e.contact?._id || e.contact };
        });
        await api.put(`/tourplans/${plan._id}`, { entries: updatedEntries });
      }
      const left = res.data?.stockLeft || [];
      if (left.length) {
        // Show the new sample numbers straight away, then let the normal refresh confirm them.
        queryClient.setQueryData(["stock-mine"], (old = []) =>
          old.map((s) => {
            const l = left.find((x) => String(x.product) === String(s.product?._id));
            return l ? { ...s, quantity: l.quantity } : s;
          })
        );
      }
      queryClient.invalidateQueries({ queryKey: ["dashboard-mr"] });
      queryClient.invalidateQueries({ queryKey: ["stock-mine"] });
      queryClient.invalidateQueries({ queryKey: ["stock"] });
      queryClient.invalidateQueries({ queryKey: ["calllogs"] });
      queryClient.invalidateQueries({ queryKey: ["tourplans"] });
      if (planId) queryClient.invalidateQueries({ queryKey: ["tourplan", planId] });
      const leftText = left.map((l) => `${products.find((p) => p._id === String(l.product))?.name || "Product"}: ${l.quantity}`).join(", ");
      toast.success(`Visit to ${contact?.name || "contact"} logged.${leftText ? ` Samples left - ${leftText}.` : ""}`);
      navigate(`/mr/visits/${res.data._id}`, { replace: true });
    },
  });

  function toggleProduct(id) {
    setSelectedProducts((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  }

  function setQty(id, value) {
    setQuantities((q) => ({ ...q, [id]: value }));
  }

  function submitVisit(e) {
    e.preventDefault();
    if (overStock.length) {
      toast.error("You entered more samples than you have. Reduce the sample quantity first.");
      return;
    }
    logVisit.mutate({
      contact: contactId,
      tourPlan: planId || null,
      productsDiscussed: selectedProducts,
      productsSold: selectedProducts
        .map((id) => ({ product: id, quantity: Number(quantities[id]) || 0 }))
        .filter((x) => x.quantity > 0),
      samplesGiven: selectedProducts
        .map((id) => ({ product: id, quantity: Number(samples[id]) || 0 }))
        .filter((x) => x.quantity > 0),
      unplanned: unplannedMode && !planId,
      notes,
    });
  }

  if (!contactId && unplannedMode) {
    return (
      <div className="page">
        <PageHeader title="Log unplanned visit" subtitle="Choose the doctor or chemist you visited.">
          <Link to="/mr" className="btn btn-neutral"><ArrowLeft aria-hidden="true" /> Back to Home</Link>
        </PageHeader>
        <div className="card card-pad">
          <div className="field">
            <label className="label" htmlFor="unplanned-contact">Contact</label>
            <select id="unplanned-contact" className="select" defaultValue="" onChange={(e) => e.target.value && setSearchParams({ contactId: e.target.value, unplanned: "1" })}>
              <option value="">Select a contact…</option>
              {allContacts.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.type}{c.territory ? `, ${c.territory}` : ""})</option>)}
            </select>
            <p className="hint" style={{ marginTop: 6 }}>Only contacts inside your assigned area are accepted when you submit.</p>
          </div>
        </div>
      </div>
    );
  }

  if (!contactId || cError) {
    return (
      <div className="page">
        <PageHeader title="Log Visit">
          <Link to="/mr" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Home
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={Stethoscope}
            title="Visit details unavailable"
            text={cError ? errMsg(cErr) : "Select a planned visit from your Home or Tour Plan page."}
          >
            <Link to="/mr" className="btn btn-primary">
              Return to Home
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  if (cLoading) {
    return (
      <div className="page">
        <PageHeader title="Log Visit" subtitle="Loading visit details…">
          <Link to="/mr" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Home
          </Link>
        </PageHeader>
        <div className="card card-pad stack">
          <span className="skeleton" style={{ width: "40%", height: 22 }} />
          <span className="skeleton" style={{ width: "75%", height: 16 }} />
          <span className="skeleton" style={{ width: "60%", height: 16 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        title={`Log Visit — ${contact?.name || ""}`}
        subtitle={[contact?.type, contact?.specialty, contact?.territory].filter(Boolean).join(" • ")}
      >
        {matchedEntry?.date && (
          <div className="date-chip">
            <CalendarDays aria-hidden="true" />
            Planned: {fmtDate(matchedEntry.date)}
          </div>
        )}
        <Link to="/mr" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Home
        </Link>
      </PageHeader>

      <div className="grid grid-main">
        <section className="card" aria-labelledby="log-form-title">
          <div className="card-head ruled">
            <div>
              <h2 className="card-title" id="log-form-title">
                <FileText aria-hidden="true" /> Visit Report
              </h2>
              <p className="card-sub">Record the products discussed and doctor feedback before submitting.</p>
            </div>
          </div>
          <div className="card-pad">
            <form onSubmit={submitVisit} className="form-stack">
              <div className="field">
                <span className="label" id="products-label">Products discussed</span>
                <div className="chips" role="group" aria-labelledby="products-label">
                  {products.map((p) => (
                    <label key={p._id} className="pick">
                      <input
                        type="checkbox"
                        checked={selectedProducts.includes(p._id)}
                        onChange={() => toggleProduct(p._id)}
                      />
                      <span className="pick-face">
                        <Check aria-hidden="true" />
                        <ProductAvatar product={p} size="xs" />
                        {p.name}
                      </span>
                    </label>
                  ))}
                  {products.length === 0 && (
                    <span className="hint">No products have been added yet.</span>
                  )}
                </div>
              </div>

              {selectedProducts.length > 0 && (
                <div className="field">
                  <span className="label">Quantity sold <span className="opt">(units, leave 0 if none)</span></span>
                  <div className="stack" style={{ gap: 8 }}>
                    {selectedProducts.map((id) => {
                      const prod = products.find((p) => p._id === id);
                      return (
                        <div key={id} className="plan-entry">
                          <strong className="who" style={{ gap: 10 }}><ProductAvatar product={prod} size="sm" />{prod?.name}</strong>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className="input"
                            style={{ width: 110 }}
                            aria-label={`Quantity sold for ${prod?.name}`}
                            value={quantities[id] ?? ""}
                            onChange={(e) => setQty(id, e.target.value)}
                            placeholder="0"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedProducts.length > 0 && (
                <div className="field">
                  <span className="label">Samples given <span className="opt">(units, leave 0 if none)</span></span>
                  <div className="stack" style={{ gap: 8 }}>
                    {selectedProducts.map((id) => {
                      const prod = products.find((p) => p._id === id);
                      const have = stockOf(id);
                      return (
                        <div key={id} className="plan-entry">
                          <strong className="who" style={{ gap: 10 }}><ProductAvatar product={prod} size="sm" /><span>{prod?.name}<span className="hint" style={{ marginLeft: 8, fontWeight: 400 }}>You have: {have}</span></span></strong>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className="input"
                            style={{ width: 110 }}
                            max={have}
                            aria-label={`Samples given for ${prod?.name}`}
                            aria-invalid={(Number(samples[id]) || 0) > have}
                            value={samples[id] ?? ""}
                            onChange={(e) => setSamples((q) => ({ ...q, [id]: e.target.value }))}
                            placeholder="0"
                          />
                          {(Number(samples[id]) || 0) > have && (
                            <span style={{ color: "var(--red-fg, #c92a2a)", fontSize: 12.5, flexBasis: "100%" }}>
                              {have === 0 ? "No samples of this product are allocated to you." : `Only ${have} available.`}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="field">
                <label className="label" htmlFor="visit-notes">Discussion notes</label>
                <textarea
                  id="visit-notes"
                  className="textarea"
                  rows="4"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter feedback, samples requested, or the doctor's remarks…"
                />
              </div>

              {logVisit.isError && (
                <div className="alert alert-error" role="alert">
                  <AlertTriangle aria-hidden="true" />
                  <span>{errMsg(logVisit.error)}</span>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <Link to="/mr" className="btn btn-neutral">
                  Cancel
                </Link>
                <button type="submit" disabled={logVisit.isPending || overStock.length > 0} className="btn btn-primary">
                  {logVisit.isPending && <Loader2 className="spin" aria-hidden="true" />}
                  {logVisit.isPending ? "Saving…" : "Submit visit report"}
                </button>
              </div>
            </form>
          </div>
        </section>

        <div className="stack">
          <section className="card" aria-labelledby="visit-contact-card">
            <div className="card-head ruled">
              <h2 className="card-title" id="visit-contact-card">
                <Stethoscope aria-hidden="true" /> Contact Details
              </h2>
              {contact?.type && <span className="badge badge-sq badge-ok">{contact.type}</span>}
            </div>
            <div className="card-pad">
              <div className="meta-row">
                <span>Name</span>
                <strong>{contact?.name || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Specialty</span>
                <strong>{contact?.specialty || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>{contact?.type === "Chemist" ? "Store / pharmacy" : "Clinic / hospital"}</span>
                <strong>{contact?.clinicName || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Territory</span>
                <strong>{contact?.territory || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Last visit</span>
                <strong>{contactData?.visits?.[0] ? fmtDate(contactData.visits[0].visitDate) : "No previous visit"}</strong>
              </div>
              {contact?.classification && (
                <div className="meta-row">
                  <span>Classification</span>
                  <strong>Class {contact.classification}</strong>
                </div>
              )}
              <div className="meta-row">
                <span>Address</span>
                <strong style={{ textAlign: "right", maxWidth: "60%" }}>{contact?.address || "—"}</strong>
              </div>
            </div>
          </section>

          {plan && (
            <section className="card" aria-labelledby="visit-plan-comment">
              <div className="card-head ruled">
                <h2 className="card-title" id="visit-plan-comment">
                  <MessageSquare aria-hidden="true" /> Manager Comment
                </h2>
                <StatusChip status={plan.status} />
              </div>
              <div className="card-pad stack" style={{ gap: 10 }}>
                <p style={{ whiteSpace: "pre-wrap", color: plan.managerComment ? "var(--text)" : "var(--text-2)" }}>
                  {plan.managerComment || "No manager comment on this tour plan."}
                </p>
                <Link to={`/mr/plan/${plan._id}`} className="link-more">
                  View {fmtMonth(plan.month)} tour plan →
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

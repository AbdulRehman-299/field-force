import React, { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Stethoscope, Pill, Package, Search, Loader2, AlertTriangle, ChevronRight } from "lucide-react";
import api from "../../api/client.js";
import LocationPicker from "../../components/LocationPicker.jsx";
import Modal from "../../components/Modal.jsx";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import { PageHeader, TableEmpty, RowSkeleton, ProductWho } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg } from "../../utils/format.js";

const TABS = [
  { key: "Doctor", label: "Doctors", icon: Stethoscope },
  { key: "Chemist", label: "Chemists", icon: Pill },
  { key: "Product", label: "Products", icon: Package },
];

const blank = () => ({ name: "", specialty: "", clinicName: "", territory: "", category: "", price: "", imageUrl: "", classification: "", latitude: "", longitude: "" });

export default function MasterData() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab = tabParam === "Chemist" || tabParam === "Product" ? tabParam : "Doctor";
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(blank());
  const [search, setSearch] = useState("");
  const [territory, setTerritory] = useState("All");
  const [toDelete, setToDelete] = useState(null); // { kind, id, name }
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: contacts = [], isLoading: cLoading } = useQuery({ queryKey: ["contacts"], queryFn: async () => (await api.get("/contacts")).data });
  const { data: products = [], isLoading: pLoading } = useQuery({ queryKey: ["products"], queryFn: async () => (await api.get("/products")).data });

  const createContact = useMutation({
    mutationFn: (payload) => api.post("/contacts", payload),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["contacts"] }); closeModal(); },
  });
  const deleteContact = useMutation({
    mutationFn: (id) => api.delete(`/contacts/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["contacts"] }),
  });
  const createProduct = useMutation({
    mutationFn: (payload) => api.post("/products", payload),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["products"] }); closeModal(); },
  });
  const [priceEdit, setPriceEdit] = useState(null);
  const updatePrice = useMutation({
    mutationFn: ({ id, price, imageUrl }) => api.put(`/products/${id}`, { price: Number(price), imageUrl: String(imageUrl || "").trim() }),
    onSuccess: () => {
      for (const k of ["products", "sales-overview", "sales-mr", "targets", "targets-mine"]) queryClient.invalidateQueries({ queryKey: [k] });
      setPriceEdit(null);
      toast.success("Product updated.");
    },
  });
  const deleteProduct = useMutation({
    mutationFn: (id) => api.delete(`/products/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["products"] }),
  });

  function closeModal() {
    setModalOpen(false);
    setForm(blank());
  }

  function openModal() {
    createContact.reset();
    createProduct.reset();
    setModalOpen(true);
  }

  function submit(e) {
    e.preventDefault();
    const name = form.name;
    if (tab === "Product") {
      createProduct.mutate({ name: form.name, category: form.category, price: form.price === "" ? 0 : Number(form.price), imageUrl: form.imageUrl.trim() }, { onSuccess: () => toast.success(`${name} was added.`) });
    } else {
      createContact.mutate(
        {
          name: form.name,
          type: tab,
          specialty: form.specialty,
          clinicName: form.clinicName,
          territory: form.territory,
          classification: tab === "Doctor" ? form.classification : "",
          latitude: form.latitude ? Number(form.latitude) : null,
          longitude: form.longitude ? Number(form.longitude) : null,
        },
        { onSuccess: () => toast.success(`${name} was added.`) }
      );
    }
  }

  function confirmDelete() {
    const t = toDelete;
    const m = t.kind === "Product" ? deleteProduct : deleteContact;
    m.mutate(t.id, {
      onSuccess: () => { toast.success(`${t.name} was removed.`); setToDelete(null); },
      onError: (e) => { toast.error(errMsg(e)); setToDelete(null); },
    });
  }

  const territories = useMemo(() => ["All", ...new Set(contacts.filter((c) => c.type === tab).map((c) => c.territory).filter(Boolean))], [contacts, tab]);

  const q = search.trim().toLowerCase();
  const filteredContacts = contacts.filter(
    (c) =>
      c.type === tab &&
      (territory === "All" || c.territory === territory) &&
      (!q || c.name.toLowerCase().includes(q) || (c.clinicName || "").toLowerCase().includes(q))
  );
  const filteredProducts = products.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.category || "").toLowerCase().includes(q));
  const counts = { Doctor: contacts.filter((c) => c.type === "Doctor").length, Chemist: contacts.filter((c) => c.type === "Chemist").length, Product: products.length };
  const pending = createContact.isPending || createProduct.isPending;
  const submitError = createContact.error || createProduct.error;
  const noun = tab === "Product" ? "product" : tab.toLowerCase();

  function switchTab(key) {
    setSearchParams({ tab: key }, { replace: true });
    setSearch("");
    setTerritory("All");
  }

  return (
    <div className="page">
      <PageHeader title="Master Data" subtitle="Manage doctors, chemists, and products.">
        <button type="button" onClick={openModal} className="btn btn-primary"><Plus aria-hidden="true" /> Add {noun}</button>
      </PageHeader>

      <section className="card">
        <div className="tabs" role="tablist" aria-label="Data type" style={{ padding: "0 12px" }}>
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="tab" onClick={() => switchTab(t.key)}>
              <t.icon aria-hidden="true" /> {t.label} <span className="count">{counts[t.key]}</span>
            </button>
          ))}
        </div>

        <div className="toolbar">
          <div className="input-group search grow">
            <Search className="lead" aria-hidden="true" />
            <input type="search" className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${TABS.find((t) => t.key === tab).label.toLowerCase()}…`} aria-label="Search" />
          </div>
          {tab !== "Product" && territories.length > 2 && (
            <select className="select" value={territory} onChange={(e) => setTerritory(e.target.value)} aria-label="Filter by territory">
              {territories.map((t) => <option key={t} value={t}>{t === "All" ? "All territories" : t}</option>)}
            </select>
          )}
          <span className="spacer">{tab === "Product" ? filteredProducts.length : filteredContacts.length} shown</span>
        </div>

        <div className="table-wrap" role="tabpanel">
          {tab !== "Product" ? (
            <table className="table stack-sm">
              <thead><tr><th>Name</th><th>Specialty</th><th>{tab === "Doctor" ? "Clinic / hospital" : "Store"}</th><th>Territory</th><th className="r">Action</th></tr></thead>
              <tbody>
                {cLoading && <RowSkeleton colSpan={5} />}
                {filteredContacts.map((c) => (
                  <tr
                    key={c._id}
                    onClick={() => navigate(`/admin/master-data/contacts/${c._id}`)}
                    style={{ cursor: "pointer" }}
                  >
                    <td data-label="Name" className="lead-cell"><div className="who-name">{c.name}</div></td>
                    <td data-label="Specialty">{c.specialty || "—"}</td>
                    <td data-label={tab === "Doctor" ? "Clinic" : "Store"}>{c.clinicName || "—"}</td>
                    <td data-label="Territory">{c.territory ? <span className="badge badge-sq badge-ok">{c.territory}</span> : "—"}</td>
                    <td className="r act">
                      <div className="row-actions">
                        <Link
                          to={`/admin/master-data/contacts/${c._id}`}
                          onClick={(ev) => ev.stopPropagation()}
                          className="btn btn-neutral btn-sm"
                        >
                          View <ChevronRight aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setToDelete({ kind: tab, id: c._id, name: c.name });
                          }}
                          className="btn btn-icon btn-danger-soft"
                          aria-label={`Delete ${c.name}`}
                          title="Delete"
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!cLoading && filteredContacts.length === 0 && (
                  <TableEmpty colSpan={5} icon={tab === "Doctor" ? Stethoscope : Pill} title={counts[tab] ? "Nothing matches your filters" : `No ${noun}s added yet`} text={counts[tab] ? "Try a different search or territory." : `Add your first ${noun} to make it available for tour plans and the map.`} />
                )}
              </tbody>
            </table>
          ) : (
            <table className="table stack-sm">
              <thead><tr><th>Name</th><th>Category</th><th>Price per pack</th><th className="r">Action</th></tr></thead>
              <tbody>
                {pLoading && <RowSkeleton colSpan={4} />}
                {filteredProducts.map((p) => (
                  <tr
                    key={p._id}
                    onClick={() => navigate(`/admin/master-data/products/${p._id}`)}
                    style={{ cursor: "pointer" }}
                  >
                    <td data-label="Name" className="lead-cell"><ProductWho product={p} size="xxl" /></td>
                    <td data-label="Category">{p.category || "—"}</td>
                    <td data-label="Price per pack" className="num strong">Rs. {Number(p.price || 0).toLocaleString()}</td>
                    <td className="r act">
                      <div className="row-actions">
                        <button type="button" className="btn btn-neutral btn-sm" onClick={(ev) => { ev.stopPropagation(); updatePrice.reset(); setPriceEdit({ id: p._id, name: p.name, price: String(p.price || 0), imageUrl: p.imageUrl || "" }); }}>
                          Edit
                        </button>
                        <Link
                          to={`/admin/master-data/products/${p._id}`}
                          onClick={(ev) => ev.stopPropagation()}
                          className="btn btn-neutral btn-sm"
                        >
                          View <ChevronRight aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setToDelete({ kind: "Product", id: p._id, name: p.name });
                          }}
                          className="btn btn-icon btn-danger-soft"
                          aria-label={`Delete ${p.name}`}
                          title="Delete"
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!pLoading && filteredProducts.length === 0 && (
                  <TableEmpty colSpan={4} icon={Package} title={products.length ? "No products match your search" : "No products added yet"} text={products.length ? "Try a different search." : "Products you add here can be selected when logging visits."} />
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <Modal open={modalOpen} onClose={closeModal} title={`Add ${noun}`} icon={tab === "Product" ? Package : tab === "Doctor" ? Stethoscope : Pill}>
        <form onSubmit={submit} className="form-stack">
          <div className="field">
            <label className="label" htmlFor="m-name">Name</label>
            <input id="m-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          {tab === "Product" ? (
            <>
              <div className="field">
                <label className="label" htmlFor="m-cat">Category <span className="opt">(optional)</span></label>
                <input id="m-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
              <div className="field">
                <label className="label" htmlFor="m-img">Image URL <span className="opt">(optional)</span></label>
                <input id="m-img" className="input" type="url" placeholder="https://res.cloudinary.com/..." value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
                {form.imageUrl.trim() && <img src={form.imageUrl.trim()} alt="Preview" style={{ marginTop: 8, width: 96, height: 96, objectFit: "contain", borderRadius: 12, border: "1px solid var(--border)", background: "#fff" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />}
              </div>
              <div className="field">
                <label className="label" htmlFor="m-price">Price per pack (Rs.)</label>
                <input id="m-price" className="input" type="number" required min="0" step="any" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="e.g. 250" />
              </div>
            </>
          ) : (
            <>
              {tab === "Doctor" && (
                <div className="field">
                  <label className="label" htmlFor="m-spec">Specialty <span className="opt">(optional)</span></label>
                  <input id="m-spec" className="input" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} />
                </div>
              )}
              <div className="field">
                <label className="label" htmlFor="m-clinic">{tab === "Doctor" ? "Clinic / hospital" : "Store name"}</label>
                <input id="m-clinic" className="input" value={form.clinicName} onChange={(e) => setForm({ ...form, clinicName: e.target.value })} />
              </div>
              {tab === "Doctor" && (
                <div className="field">
                  <label className="label" htmlFor="m-class">Classification <span className="opt">(A = 4 visits/month, B = 2, C = 1)</span></label>
                  <select id="m-class" className="select" value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value })}>
                    <option value="">Not classified</option>
                    <option value="A">Class A</option><option value="B">Class B</option><option value="C">Class C</option>
                  </select>
                </div>
              )}
              <div className="field">
                <label className="label" htmlFor="m-terr">Territory</label>
                <input id="m-terr" className="input" value={form.territory} onChange={(e) => setForm({ ...form, territory: e.target.value })} />
              </div>
              <div className="field">
                <span className="label">Location</span>
                <LocationPicker
                  lat={form.latitude}
                  lng={form.longitude}
                  onChange={(la, ln) => setForm((f) => ({ ...f, latitude: la, longitude: ln }))}
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label className="label" htmlFor="m-lat">Latitude</label>
                  <input id="m-lat" className="input" type="number" step="any" placeholder="31.5204" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="m-lng">Longitude</label>
                  <input id="m-lng" className="input" type="number" step="any" placeholder="74.3587" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
                </div>
              </div>
            </>
          )}
          {submitError && <div className="alert alert-error" role="alert"><AlertTriangle aria-hidden="true" /><span>{errMsg(submitError)}</span></div>}
          <div className="modal-foot" style={{ marginTop: 4 }}>
            <button type="button" className="btn btn-neutral" onClick={closeModal}>Cancel</button>
            <button type="submit" disabled={pending} className="btn btn-primary">
              {pending && <Loader2 className="spin" aria-hidden="true" />}
              Add {noun}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!priceEdit} onClose={() => setPriceEdit(null)} title={`Edit product — ${priceEdit?.name || ""}`} icon={Package}>
        <form
          className="form-stack"
          onSubmit={(e) => { e.preventDefault(); updatePrice.mutate({ id: priceEdit.id, price: priceEdit.price, imageUrl: priceEdit.imageUrl }); }}
        >
          <div className="field">
            <label className="label" htmlFor="m-newprice">Price per pack (Rs.)</label>
            <input id="m-newprice" className="input" type="number" required min="0" step="any" inputMode="decimal" value={priceEdit?.price || ""} onChange={(e) => setPriceEdit({ ...priceEdit, price: e.target.value })} />
            <p className="hint" style={{ margin: "6px 0 0" }}>Sales are stored as pack quantities, so this changes the value of every sale and target for this product, past and present.</p>
          </div>
          <div className="field">
            <label className="label" htmlFor="m-newimg">Image URL</label>
            <input id="m-newimg" className="input" type="url" placeholder="https://res.cloudinary.com/..." value={priceEdit?.imageUrl || ""} onChange={(e) => setPriceEdit({ ...priceEdit, imageUrl: e.target.value })} />
          </div>
          {updatePrice.isError && <div className="alert alert-error" role="alert"><span>{errMsg(updatePrice.error)}</span></div>}
          <div className="modal-foot">
            <button type="button" className="btn btn-neutral" onClick={() => setPriceEdit(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={updatePrice.isPending}>Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={`Delete this ${toDelete?.kind === "Product" ? "product" : toDelete?.kind?.toLowerCase() || "record"}?`}
        message={toDelete ? `${toDelete.name} will be permanently removed from master data.` : ""}
        confirmLabel="Delete"
        loading={deleteContact.isPending || deleteProduct.isPending}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}

import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, ClipboardList, Package } from "lucide-react";
import api from "../../api/client.js";
import { Avatar, EmptyState, PageHeader, TableEmpty, ProductAvatar, ProductImage } from "../../components/ui.jsx";
import { errMsg, fmtDate, fmtTime } from "../../utils/format.js";

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["product-detail", id],
    queryFn: async () => (await api.get(`/products/${id}`)).data,
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="Product Details" subtitle="Loading product record…">
          <Link to="/admin/master-data?tab=Product" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Products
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

  if (isError || !data?.product) {
    return (
      <div className="page">
        <PageHeader title="Product Details">
          <Link to="/admin/master-data?tab=Product" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Products
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={Package}
            title="Product not found"
            text={isError ? errMsg(error) : "This product could not be loaded."}
          >
            <Link to="/admin/master-data?tab=Product" className="btn btn-primary">
              Return to Products
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  const { product, visits = [] } = data;
  const totalSamples = visits.reduce((sum, v) => {
    const match = (v.samplesGiven || []).find((s) => String(s.product?._id || s.product) === String(product._id));
    return sum + Number(match?.quantity || 0);
  }, 0);

  return (
    <div className="page">
      <PageHeader title={product.name} subtitle={product.category || "Uncategorized product"}>
        {product.category && <span className="badge badge-sq badge-ok">{product.category}</span>}
        <Link to="/admin/master-data?tab=Product" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Products
        </Link>
      </PageHeader>

      <section className="card" aria-labelledby="prod-info-title">
        <div className="card-head ruled">
          <h2 className="card-title" id="prod-info-title">
            <Package aria-hidden="true" /> Product Summary
          </h2>
        </div>
        <div className="card-pad prod-summary">
          <ProductImage product={product} size={260} />
          <div className="prod-summary-body">
          <div className="grid grid-even" style={{ marginBottom: 16, gap: 0, border: "1px solid var(--border)", borderRadius: 12 }}>
            <div className="stat">
              <div className="k">Visits discussed</div>
              <div className="v">{visits.length}</div>
            </div>
            <div className="stat" style={{ borderLeft: "1px solid var(--border)" }}>
              <div className="k">Samples distributed</div>
              <div className="v">{totalSamples}</div>
            </div>
          </div>

          <div className="meta-row">
            <span>Product name</span>
            <strong className="who" style={{ gap: 10 }}><ProductAvatar product={product} size="sm" />{product.name}</strong>
          </div>
          <div className="meta-row">
            <span>Price per pack</span>
            <strong>Rs. {Number(product.price || 0).toLocaleString()}</strong>
          </div>
          <div className="meta-row">
            <span>Category</span>
            <strong>{product.category || "—"}</strong>
          </div>
          <div className="meta-row">
            <span>Added on</span>
            <strong>{fmtDate(product.createdAt)}</strong>
          </div>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="prod-visits-title">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title" id="prod-visits-title">
              <ClipboardList aria-hidden="true" /> Call Reports Mentioning {product.name} ({visits.length})
            </h2>
            <p className="card-sub">Visits where this product was discussed or given as a sample</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr>
                <th>Date</th>
                <th>Representative</th>
                <th>Contact</th>
                <th>Samples</th>
                <th>Notes</th>
                <th className="r">Details</th>
              </tr>
            </thead>
            <tbody>
              {visits.map((v) => {
                const sample = (v.samplesGiven || []).find(
                  (s) => String(s.product?._id || s.product) === String(product._id)
                );
                return (
                  <tr
                    key={v._id}
                    onClick={() => navigate(`/admin/reports/logs/${v._id}`)}
                    style={{ cursor: "pointer" }}
                  >
                    <td data-label="Date" className="nowrap">
                      <div className="strong num">{fmtDate(v.visitDate)}</div>
                      <div className="who-sub num">{fmtTime(v.visitDate)}</div>
                    </td>
                    <td data-label="Representative" className="lead-cell">
                      <div className="who">
                        <Avatar name={v.user?.name || "?"} size="sm" />
                        <div>
                          <div className="who-name">{v.user?.name || "Unknown Representative"}</div>
                          {v.user?.employeeCode && <div className="who-sub">{v.user.employeeCode}</div>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Contact">
                      <div className="strong">{v.contact?.name || "Unknown Contact"}</div>
                      <div className="who-sub">
                        {[v.contact?.type, v.contact?.territory].filter(Boolean).join(" • ") || "—"}
                      </div>
                    </td>
                    <td data-label="Samples" className="num">
                      {sample ? `${sample.quantity} pcs` : "—"}
                    </td>
                    <td data-label="Notes" className="muted" style={{ maxWidth: 240 }}>
                      <span
                        style={{
                          display: "block",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {v.notes || "—"}
                      </span>
                    </td>
                    <td className="r act">
                      <Link
                        to={`/admin/reports/logs/${v._id}`}
                        onClick={(ev) => ev.stopPropagation()}
                        className="btn btn-neutral btn-sm"
                      >
                        View <ChevronRight aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {visits.length === 0 && (
                <TableEmpty
                  colSpan={6}
                  icon={ClipboardList}
                  title="No visit logs yet"
                  text={`${product.name} has not been referenced in any call reports yet.`}
                />
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

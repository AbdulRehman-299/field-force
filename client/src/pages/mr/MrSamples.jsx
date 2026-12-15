import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Package } from "lucide-react";
import api from "../../api/client.js";
import { PageHeader, RowSkeleton, TableEmpty, ProductWho } from "../../components/ui.jsx";

export default function MrSamples() {
  const { data: stock = [], isLoading } = useQuery({ queryKey: ["stock-mine"], queryFn: async () => (await api.get("/stock/mine")).data });
  const total = stock.reduce((a, s) => a + (s.quantity || 0), 0);
  return (
    <div className="page">
      <PageHeader title="My samples" subtitle="Samples allocated to you. You cannot give more than you hold when logging a visit." />
      <section className="card">
        <div className="card-head ruled"><div><h2 className="card-title"><Package aria-hidden="true" /> Samples in hand</h2><p className="card-sub">{total} units across {stock.length} product{stock.length === 1 ? "" : "s"}</p></div></div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>Product</th><th>Category</th><th className="r">Available</th></tr></thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={3} />}
              {stock.map((s) => (
                <tr key={s._id}>
                  <td data-label="Product" className="strong"><ProductWho product={s.product} nameClass="" /></td>
                  <td data-label="Category">{s.product?.category || "—"}</td>
                  <td data-label="Available" className="r num strong">{s.quantity}{s.quantity <= 5 && <span className="badge badge-warn" style={{ marginLeft: 8 }}>Low</span>}</td>
                </tr>
              ))}
              {!isLoading && stock.length === 0 && <TableEmpty colSpan={3} icon={Package} title="No samples allocated yet" text="Your manager or admin allocates samples product by product." />}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ScrollText, Search } from "lucide-react";
import api from "../../api/client.js";
import { PageHeader, RowSkeleton, TableEmpty } from "../../components/ui.jsx";
import Pager from "../../components/Pager.jsx";
import { fmtDate, fmtTime } from "../../utils/format.js";

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["audit", page, q],
    queryFn: async () => (await api.get("/audit", { params: { page, limit: 25, q } })).data,
    keepPreviousData: true,
  });
  const items = data?.items || [];

  return (
    <div className="page">
      <PageHeader title="Audit log" subtitle="A record of approvals, rejections and account or settings changes." />
      <section className="card">
        <div className="toolbar">
          <div className="input-group search grow">
            <Search className="lead" aria-hidden="true" />
            <input type="search" className="input" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by person, action or detail…" aria-label="Search audit log" />
          </div>
          <span className="spacer">{data?.total ?? 0} entries</span>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={4} />}
              {items.map((a) => (
                <tr key={a._id}>
                  <td data-label="When" className="nowrap num">{fmtDate(a.createdAt)}<div className="who-sub">{fmtTime(a.createdAt)}</div></td>
                  <td data-label="Who"><div className="strong">{a.actorName || "System"}</div><div className="who-sub">{a.actorRole}</div></td>
                  <td data-label="Action" className="strong">{a.action}</td>
                  <td data-label="Detail" className="muted">{a.detail || "—"}</td>
                </tr>
              ))}
              {!isLoading && items.length === 0 && <TableEmpty colSpan={4} icon={ScrollText} title="No activity recorded yet" text="Approvals, rejections and account changes will appear here." />}
            </tbody>
          </table>
        </div>
        <Pager page={data?.page || 1} pages={data?.pages || 1} setPage={setPage} total={data?.total || 0} size={25} />
      </section>
    </div>
  );
}

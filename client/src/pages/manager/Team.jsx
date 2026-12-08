import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import api from "../../api/client.js";
import { Avatar, PageHeader, EmptyState } from "../../components/ui.jsx";
import { fmtDate } from "../../utils/format.js";

export default function Team() {
  const { data: team = [], isLoading } = useQuery({ queryKey: ["team"], queryFn: async () => (await api.get("/users")).data });
  const { data: logs = [] } = useQuery({ queryKey: ["calllogs"], queryFn: async () => (await api.get("/calllogs")).data });

  const monthStart = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, []);

  return (
    <div className="page">
      <PageHeader title="My Team" subtitle="Representatives reporting to you and their recent activity.">
        {team.length > 0 && <span className="badge badge-ok badge-sq">{team.length} {team.length === 1 ? "representative" : "representatives"}</span>}
      </PageHeader>

      <div className="grid grid-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))" }}>
        {isLoading &&
          [0, 1, 2].map((i) => (
            <div className="card card-pad" key={i}>
              <span className="skeleton" style={{ width: "60%", height: 18 }} />
              <div style={{ height: 70 }} />
            </div>
          ))}
        {team.map((mr) => {
          const mrLogs = logs.filter((l) => l.user?._id === mr._id);
          const thisMonth = mrLogs.filter((l) => new Date(l.visitDate) >= monthStart).length;
          const last = mrLogs[0]?.visitDate; // API returns newest first
          return (
            <article key={mr._id} className="card card-pad">
              <div className="who">
                <Avatar name={mr.name} size="lg" />
                <div style={{ minWidth: 0 }}>
                  <div className="who-name" style={{ fontSize: 15.5 }}>{mr.name}</div>
                  <div className="who-sub">{[mr.employeeCode, mr.territory].filter(Boolean).join(" • ")}</div>
                </div>
              </div>
              <div style={{ marginTop: 16 }}>
                <div className="meta-row"><span>Total visits logged</span><strong>{mrLogs.length}</strong></div>
                <div className="meta-row"><span>Visits this month</span><strong>{thisMonth}</strong></div>
                <div className="meta-row"><span>Last visit</span><strong>{last ? fmtDate(last) : "—"}</strong></div>
              </div>
            </article>
          );
        })}
      </div>
      {!isLoading && team.length === 0 && (
        <div className="card">
          <EmptyState icon={Users} title="No representatives yet" text="No representatives assigned to you yet. Ask an admin to add them to your team." />
        </div>
      )}
    </div>
  );
}

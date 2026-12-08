import React from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../../api/client.js";
import LahoreMap, { PIN_COLORS } from "../../components/LahoreMap.jsx";
import { PageHeader } from "../../components/ui.jsx";

export default function CompanyMap() {
  const { data: contacts = [] } = useQuery({ queryKey: ["contacts"], queryFn: async () => (await api.get("/contacts")).data });

  const byTerritory = contacts.reduce((acc, c) => {
    acc[c.territory] = (acc[c.territory] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="page">
      <PageHeader title="Company Map — Lahore" subtitle="All doctors and chemists across every territory." />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div className="chips">
          {Object.entries(byTerritory).map(([t, count]) => (
            <span key={t} className="chip" style={{ cursor: "default" }}>
              {t || "Unassigned"} <span className="n" style={{ color: "var(--green-700)", opacity: 1, fontWeight: 700 }}>{count}</span>
            </span>
          ))}
        </div>
        <div className="legend">
          <span><span className="dot-key" style={{ background: PIN_COLORS.Doctor }} />Doctors / Hospitals</span>
          <span><span className="dot-key" style={{ background: PIN_COLORS.Chemist }} />Chemists / Pharmacies</span>
        </div>
      </div>

      <LahoreMap contacts={contacts} height="min(620px, 68vh)" />
    </div>
  );
}

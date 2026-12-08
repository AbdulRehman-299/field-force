import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../../api/client.js";
import LahoreMap, { PIN_COLORS } from "../../components/LahoreMap.jsx";
import { PageHeader } from "../../components/ui.jsx";

export default function TeamMap() {
  const [territory, setTerritory] = useState("All");
  const { data: contacts = [] } = useQuery({ queryKey: ["contacts"], queryFn: async () => (await api.get("/contacts")).data });

  const territories = ["All", ...new Set(contacts.map((c) => c.territory).filter(Boolean))];
  const filtered = territory === "All" ? contacts : contacts.filter((c) => c.territory === territory);

  return (
    <div className="page">
      <PageHeader title="Team Map — Lahore" subtitle="Doctors and chemists across your assigned territories." />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div className="chips" role="group" aria-label="Filter by territory">
          {territories.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={territory === t} onClick={() => setTerritory(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="legend">
          <span><span className="dot-key" style={{ background: PIN_COLORS.Doctor }} />Doctors / Hospitals</span>
          <span><span className="dot-key" style={{ background: PIN_COLORS.Chemist }} />Chemists / Pharmacies</span>
          <span style={{ color: "var(--text)", fontWeight: 600 }}>{filtered.length} locations shown</span>
        </div>
      </div>

      <LahoreMap contacts={filtered} height="min(620px, 68vh)" />
    </div>
  );
}

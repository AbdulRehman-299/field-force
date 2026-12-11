import React, { useState } from "react";
import { FileSpreadsheet, Download, Check } from "lucide-react";
import { downloadCSV } from "../../utils/exporters.js";

export default function CsvReportCard({ payload }) {
  const [done, setDone] = useState(false);
  const filename = payload?.filename || "fieldforce_report.csv";
  const ready = typeof payload?.csvContent === "string" && payload.csvContent.length > 0;

  function download() {
    downloadCSV(filename, payload.csvContent);
    setDone(true);
    setTimeout(() => setDone(false), 2500);
  }

  return (
    <div className="ai-card">
      <div className="ai-card-head">
        <span className="ai-card-ico"><FileSpreadsheet aria-hidden="true" /></span>
        <div>
          <strong>{payload?.title || "Report"}</strong>
          <span>
            {[payload?.periodLabel, payload?.scopeLabel].filter(Boolean).join(" • ")}
            {typeof payload?.rowCount === "number" ? ` • ${payload.rowCount} row${payload.rowCount === 1 ? "" : "s"}` : ""}
          </span>
        </div>
      </div>

      {payload?.stats?.length > 0 && (
        <dl className="ai-stats">
          {payload.stats.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="ai-card-foot">
        <span className="hint">{ready ? filename : "This older report has expired. Ask the assistant again."}</span>
        <button type="button" className="btn btn-primary btn-sm" onClick={download} disabled={!ready}>
          {done ? <Check /> : <Download />} {done ? "Downloaded" : payload?.buttonLabel || "Download CSV"}
        </button>
      </div>
    </div>
  );
}

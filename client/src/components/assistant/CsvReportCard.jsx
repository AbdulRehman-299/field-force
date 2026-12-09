import React, { useState } from "react";
import { FileSpreadsheet, Download, Loader2 } from "lucide-react";
import api from "../../api/client.js";
import { useToast } from "../Toast.jsx";
import { downloadCSV } from "../../utils/exporters.js";
import { errMsg, fmtDate } from "../../utils/format.js";

function saveBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CsvReportCard({ payload }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const filename = payload?.filename || "fieldforce_report.csv";

  async function download() {
    setBusy(true);
    try {
      if (payload?.csv) {
        downloadCSV(filename, payload.csv);
      } else {
        const { data } = await api.get("/ai-tools/export-report", {
          params: { type: payload.reportType, from: payload.from, to: payload.to, format: "csv" },
          responseType: "blob",
        });
        saveBlob(filename, data);
      }
    } catch (err) {
      let message = errMsg(err, "Could not download the report.");
      const blob = err?.response?.data;
      if (blob instanceof Blob) {
        try {
          message = JSON.parse(await blob.text()).message || message;
        } catch {
          // keep the generic message
        }
      }
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ai-card">
      <div className="ai-card-head">
        <span className="ai-card-ico"><FileSpreadsheet aria-hidden="true" /></span>
        <div>
          <strong>{payload?.title || "Report"}</strong>
          <span>
            {payload?.from && payload?.to ? `${fmtDate(payload.from)} – ${fmtDate(payload.to)}` : "Selected period"}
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
        <span className="hint">{filename}</span>
        <button type="button" className="btn btn-primary btn-sm" onClick={download} disabled={busy}>
          {busy ? <Loader2 className="spin" /> : <Download />} Download CSV
        </button>
      </div>
    </div>
  );
}

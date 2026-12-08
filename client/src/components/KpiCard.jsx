import React from "react";

/**
 * tone: "up" | "down" | "warn" | undefined — colours the supporting line.
 * `trend` is an optional bold fragment (e.g. "12%") rendered before `sub`.
 */
export default function KpiCard({ label, value, sub, trend, tone, TrendIcon, Icon, loading = false }) {
  return (
    <div className="kpi">
      <div className="kpi-icon">{Icon && <Icon strokeWidth={2} />}</div>
      <div className="kpi-body">
        <div className="kpi-label">{label}</div>
        <div className="kpi-value">
          {loading ? <span className="skeleton" style={{ width: 54, height: 30 }} /> : value}
        </div>
        {(sub || trend) && (
          <div className={`kpi-sub ${tone || ""}`}>
            {TrendIcon && <TrendIcon />}
            {trend && <strong>{trend}</strong>}
            <span>{sub}</span>
          </div>
        )}
      </div>
    </div>
  );
}

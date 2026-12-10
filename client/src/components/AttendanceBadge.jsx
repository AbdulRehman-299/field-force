import React from "react";

const RED = new Set(["Late", "Wrong location", "Late + wrong location", "Missed", "Not punched in"]);

export const isRedStatus = (s) => RED.has(s);

export default function AttendanceBadge({ status }) {
  const cls = status === "On time" ? "badge-ok" : RED.has(status) ? "badge-bad" : status === "On leave" ? "badge-warn" : "badge-muted";
  return <span className={`badge ${cls}`}>{status}</span>;
}

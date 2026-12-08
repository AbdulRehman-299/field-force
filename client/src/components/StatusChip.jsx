import React from "react";
import { Check, Clock, X, Pencil, CircleDot } from "lucide-react";

const config = {
  Pending: { cls: "badge-warn", Icon: Clock },
  Draft: { cls: "badge-muted", Icon: Pencil },
  Approved: { cls: "badge-ok", Icon: Check },
  Rejected: { cls: "badge-bad", Icon: X },
  Visited: { cls: "badge-ok", Icon: Check },
  Upcoming: { cls: "badge-muted", Icon: Clock },
  Active: { cls: "badge-ok", Icon: CircleDot },
  Inactive: { cls: "badge-muted", Icon: CircleDot },
};

export default function StatusChip({ status }) {
  const { cls, Icon } = config[status] || { cls: "badge-muted", Icon: CircleDot };
  return (
    <span className={`badge ${cls}`}>
      <Icon aria-hidden="true" /> {status}
    </span>
  );
}

import React from "react";
import { initials } from "../utils/format.js";

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

export function Avatar({ name, size = "" }) {
  return (
    <span className={`avatar ${size}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, text, children }) {
  return (
    <div className="empty">
      {Icon && (
        <span className="empty-ico">
          <Icon />
        </span>
      )}
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}

/** A full-width "nothing here" row for tables. */
export function TableEmpty({ colSpan, icon, title, text, children }) {
  return (
    <tr className="empty-row">
      <td colSpan={colSpan}>
        <EmptyState icon={icon} title={title} text={text}>
          {children}
        </EmptyState>
      </td>
    </tr>
  );
}

export function RowSkeleton({ colSpan, rows = 3 }) {
  return Array.from({ length: rows }).map((_, i) => (
    <tr key={i}>
      <td colSpan={colSpan}>
        <span className="skeleton" style={{ width: `${70 - i * 12}%`, height: 16 }} />
      </td>
    </tr>
  ));
}

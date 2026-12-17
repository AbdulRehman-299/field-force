import React, { useState } from "react";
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

/** Round product picture (same look as a profile picture). Falls back to initials when there is no image. */
export function ProductAvatar({ product, size = "" }) {
  const [failed, setFailed] = useState(false);
  const url = product?.imageUrl;
  if (!url || failed) return <Avatar name={product?.name || "?"} size={size} />;
  return (
    <span className={`avatar has-img ${size}`} aria-hidden="true">
      <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
    </span>
  );
}

/** Large product picture (rounded square). Falls back to the initials tile when there is no image. */
export function ProductImage({ product, size = 240 }) {
  const [failed, setFailed] = useState(false);
  const url = product?.imageUrl;
  const initials = String(product?.name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="prod-hero" style={{ width: size, height: size }}>
      {url && !failed ? <img src={url} alt={product?.name || "Product"} onError={() => setFailed(true)} /> : <span>{initials}</span>}
    </div>
  );
}

/** Product picture + name, side by side. `sub` is an optional small line under the name. */
export function ProductWho({ product, size = "sm", sub, nameClass = "who-name" }) {
  return (
    <div className="who">
      <ProductAvatar product={product} size={size} />
      <div>
        <div className={nameClass}>{product?.name}</div>
        {sub && <div className="who-sub">{sub}</div>}
      </div>
    </div>
  );
}

/** Inline list of products, each with a small round picture (used where products were a comma list). */
export function ProductInlineList({ products = [], empty = "—" }) {
  const list = (products || []).filter((p) => p && p.name);
  if (list.length === 0) return empty;
  return (
    <span className="prod-inline-list">
      {list.map((p) => (
        <span className="prod-inline" key={p._id || p.name}>
          <ProductAvatar product={p} size="xs" />
          {p.name}
        </span>
      ))}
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

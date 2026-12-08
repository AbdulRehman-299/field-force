import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Client-side pagination: usePaged(items, 10) -> { page, setPage, pages, slice }. */
export function usePaged(items, size = 10) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / size));
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const slice = items.slice((page - 1) * size, page * size);
  return { page, setPage, pages, slice, total: items.length, size };
}

export default function Pager({ page, pages, setPage, total, size }) {
  if (pages <= 1) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  return (
    <div className="pager" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px 16px", flexWrap: "wrap" }}>
      <span className="hint">Showing {from}–{to} of {total}</span>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button type="button" className="btn btn-sm btn-neutral" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft aria-hidden="true" /> Prev</button>
        <span className="hint">Page {page} of {pages}</span>
        <button type="button" className="btn btn-sm btn-neutral" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">Next <ChevronRight aria-hidden="true" /></button>
      </div>
    </div>
  );
}

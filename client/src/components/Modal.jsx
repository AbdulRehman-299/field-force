import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function Modal({ open, onClose, title, icon: Icon, children, wide = false }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const first = panelRef.current?.querySelector("input:not([type=hidden]), select, textarea");
    (first || panelRef.current)?.focus();

    function onKey(e) {
      if (e.key === "Escape") onClose?.();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="overlay">
      <div className="modal" style={wide ? { maxWidth: 920 } : undefined} role="dialog" aria-modal="true" aria-label={title} ref={panelRef} tabIndex={-1}>
        <div className="modal-head">
          <h3 className="modal-title">
            {Icon && (
              <span className="t-ico">
                <Icon />
              </span>
            )}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{title}</span>
          </h3>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Close dialog" style={{ width: 36, height: 36 }}>
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}

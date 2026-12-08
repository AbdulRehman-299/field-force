import React from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import Modal from "./Modal.jsx";

/** Asks before a destructive action. The caller still owns the actual mutation. */
export default function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", loading = false, onConfirm, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={title} icon={AlertTriangle}>
      <p style={{ color: "var(--text-2)", fontSize: 14.5, lineHeight: 1.6 }}>{message}</p>
      <div className="modal-foot">
        <button type="button" className="btn btn-neutral" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={loading}>
          {loading && <Loader2 className="spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

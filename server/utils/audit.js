import AuditLog from "../models/AuditLog.js";

// Records who did what. Never throws, so it can never break the main action.
export async function audit(req, action, entity = "", entityId = "", detail = "") {
  try {
    await AuditLog.create({
      actor: req.user?._id,
      actorName: req.user?.name || "",
      actorRole: req.user?.role || "",
      action,
      entity,
      entityId: String(entityId || ""),
      detail: String(detail || "").slice(0, 500),
    });
  } catch (err) {
    console.error("audit failed:", err.message);
  }
}

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MapPin, ShieldAlert, Ban, CheckCircle2, Loader2, ClipboardList, MessageSquare, Users, Search } from "lucide-react";
import Pager, { usePaged } from "../../components/Pager.jsx";
import api from "../../api/client.js";
import Modal from "../../components/Modal.jsx";
import VisitMapModal from "../../components/VisitMapModal.jsx";
import { Avatar, PageHeader, RowSkeleton, TableEmpty } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtDate, fmtTime } from "../../utils/format.js";

const FILTERS = ["All", "Flagged", "Verified", "Rejected"];

export default function ManagerVisits() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [filter, setFilter] = useState("All");
  const [mapLog, setMapLog] = useState(null);
  const [rejectLog, setRejectLog] = useState(null);
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [commentLog, setCommentLog] = useState(null);
  const [commentText, setCommentText] = useState("");

  const { data: logs = [], isLoading } = useQuery({ queryKey: ["calllogs"], queryFn: async () => (await api.get("/calllogs")).data });

  const reject = useMutation({
    mutationFn: ({ id, reason }) => api.put(`/calllogs/${id}/reject`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calllogs"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-manager"] });
      toast.success("Visit rejected. It is back on the representative's list.");
      setRejectLog(null);
      setReason("");
    },
  });

  const comment = useMutation({
    mutationFn: ({ id, text }) => api.post(`/calllogs/${id}/comment`, { text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calllogs"] });
      toast.success("Comment sent to the representative.");
      setCommentLog(null);
      setCommentText("");
    },
  });
  const joint = useMutation({
    mutationFn: ({ id, jointVisit }) => api.put(`/calllogs/${id}/joint`, { jointVisit }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["calllogs"] }),
  });

  const status = (l) => l.verification || "Verified";
  const flaggedCount = logs.filter((l) => status(l) === "Flagged").length;
  const q = search.trim().toLowerCase();
  const filtered = logs.filter((l) => (filter === "All" || status(l) === filter) && (!q || `${l.user?.name} ${l.contact?.name}`.toLowerCase().includes(q)));
  const paged = usePaged(filtered, 10);
  const shown = paged.slice;

  return (
    <div className="page">
      <PageHeader title="Visits" subtitle="Every visit report from your team. Visits submitted away from the contact are highlighted." />
      <div className="card">
        <div className="tabs" role="tablist" aria-label="Visit status" style={{ padding: "0 12px" }}>
          {FILTERS.map((f) => (
            <button key={f} type="button" role="tab" aria-selected={filter === f} className="tab" onClick={() => setFilter(f)}>
              {f}
              {f === "Flagged" && <span className={`count ${flaggedCount ? "alert" : ""}`}>{flaggedCount}</span>}
            </button>
          ))}
        </div>
        <div style={{ padding: "12px 16px" }}>
          <div className="input-group" style={{ maxWidth: 320 }}>
            <Search className="lead" aria-hidden="true" />
            <input className="input" type="search" placeholder="Search representative or contact" aria-label="Search visits" value={search} onChange={(e) => { setSearch(e.target.value); paged.setPage(1); }} />
          </div>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr><th>Representative</th><th>Doctor / chemist</th><th>Submitted</th><th>Location check</th><th className="r">Action</th></tr>
            </thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={5} />}
              {!isLoading && shown.map((l) => (
                <tr key={l._id} style={status(l) === "Flagged" ? { background: "#FDECEC" } : undefined}>
                  <td data-label="Representative" className="lead-cell">
                    <div className="who"><Avatar name={l.user?.name} size="sm" /><div><div className="who-name">{l.user?.name}</div><div className="who-sub">{l.user?.employeeCode}</div></div></div>
                  </td>
                  <td data-label="Doctor / chemist">
                    <div className="strong">{l.contact?.name}</div>
                    <div className="who-sub">{l.contact?.type}{l.contact?.clinicName ? ` · ${l.contact.clinicName}` : ""}</div>
                    {l.unplanned && <span className="badge badge-muted">Unplanned</span>}
                    {l.jointVisit && <span className="badge badge-ok" style={{ marginLeft: 4 }}>Joint visit</span>}
                  </td>
                  <td data-label="Submitted" className="num">{fmtDate(l.visitDate)}<div className="who-sub">{fmtTime(l.visitDate)}</div></td>
                  <td data-label="Location check">
                    {status(l) === "Verified" && <span className="badge badge-ok"><CheckCircle2 aria-hidden="true" /> Verified{l.distanceMeters != null ? ` · ${l.distanceMeters} m` : ""}</span>}
                    {status(l) === "Flagged" && (
                      <>
                        <span className="badge badge-bad"><ShieldAlert aria-hidden="true" /> Flagged</span>
                        <div className="who-sub" style={{ maxWidth: 260 }}>{l.flagReason}</div>
                      </>
                    )}
                    {status(l) === "Rejected" && (
                      <>
                        <span className="badge badge-muted"><Ban aria-hidden="true" /> Rejected</span>
                        {l.rejectReason && <div className="who-sub" style={{ maxWidth: 260 }}>{l.rejectReason}</div>}
                      </>
                    )}
                  </td>
                  <td className="r act">
                    <div className="row-actions">
                      <button type="button" className="btn btn-sm btn-neutral" onClick={() => setMapLog(l)}><MapPin aria-hidden="true" /> View on map</button>
                      <button type="button" className="btn btn-sm btn-neutral" onClick={() => { setCommentLog(l); setCommentText(""); }}><MessageSquare aria-hidden="true" /> Comment{l.comments?.length ? ` (${l.comments.length})` : ""}</button>
                      <button type="button" className="btn btn-sm btn-neutral" disabled={joint.isPending} onClick={() => joint.mutate({ id: l._id, jointVisit: !l.jointVisit })}><Users aria-hidden="true" /> {l.jointVisit ? "Unmark joint" : "Joint visit"}</button>
                      {status(l) !== "Rejected" && (
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => { setRejectLog(l); setReason(""); }}><Ban aria-hidden="true" /> Reject</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!isLoading && shown.length === 0 && <TableEmpty colSpan={5} icon={ClipboardList} title="No visits here" text="Visit reports from your team will appear in this list." />}
            </tbody>
          </table>
        </div>
        <Pager {...paged} />
      </div>

      <Modal open={!!commentLog} onClose={() => setCommentLog(null)} title={`Comment — ${commentLog?.contact?.name || ""}`} icon={MessageSquare}>
        {(commentLog?.comments || []).map((c, i) => (
          <p key={i} style={{ fontSize: 13.5, margin: "0 0 8px" }}><strong>{c.byName}</strong>: {c.text} <span className="hint">({fmtDate(c.at)})</span></p>
        ))}
        <div className="field">
          <label className="label" htmlFor="cmt-text">Feedback for {commentLog?.user?.name}</label>
          <textarea id="cmt-text" className="textarea" rows="3" value={commentText} onChange={(e) => setCommentText(e.target.value)} />
        </div>
        {comment.isError && <div className="alert alert-error" role="alert"><span>{errMsg(comment.error)}</span></div>}
        <div className="modal-foot">
          <button type="button" className="btn btn-neutral" onClick={() => setCommentLog(null)}>Close</button>
          <button type="button" className="btn btn-primary" disabled={comment.isPending || !commentText.trim()} onClick={() => comment.mutate({ id: commentLog._id, text: commentText })}>
            {comment.isPending && <Loader2 className="spin" aria-hidden="true" />} Send comment
          </button>
        </div>
      </Modal>

      <VisitMapModal open={!!mapLog} onClose={() => setMapLog(null)} log={mapLog} />

      <Modal open={!!rejectLog} onClose={() => setRejectLog(null)} title={`Reject visit — ${rejectLog?.contact?.name || ""}`} icon={Ban}>
        <p style={{ color: "var(--text-2)", fontSize: 14.5, lineHeight: 1.6, marginBottom: 12 }}>
          Only this visit is rejected. It will show up again in {rejectLog?.user?.name}'s panel so it can be logged properly.
        </p>
        <div className="field">
          <label className="label" htmlFor="rej-reason">Reason <span className="opt">(shown to the representative)</span></label>
          <textarea id="rej-reason" className="textarea" rows="3" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        {reject.isError && <div className="alert alert-error" role="alert"><span>{errMsg(reject.error)}</span></div>}
        <div className="modal-foot">
          <button type="button" className="btn btn-neutral" onClick={() => setRejectLog(null)}>Cancel</button>
          <button type="button" className="btn btn-danger" disabled={reject.isPending} onClick={() => reject.mutate({ id: rejectLog._id, reason })}>
            {reject.isPending && <Loader2 className="spin" aria-hidden="true" />} Reject visit
          </button>
        </div>
      </Modal>
    </div>
  );
}

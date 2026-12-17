import React, { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Plus, History, ChevronDown, Trash2, Send, Loader2, AlertTriangle, MessageSquare } from "lucide-react";
import api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../components/Toast.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import Markdown from "../utils/markdown.jsx";
import TourPlanDraftCard from "../components/assistant/TourPlanDraftCard.jsx";
import CsvReportCard from "../components/assistant/CsvReportCard.jsx";
import NewsletterCard from "../components/assistant/NewsletterCard.jsx";
import InventoryCard from "../components/assistant/InventoryCard.jsx";
import { errMsg, fmtTime, timeAgo } from "../utils/format.js";

const SUGGESTIONS = {
  MR: ["Mujhe batao kis doctor se milna chahiye? Tour plan bana do", "Mere paas kaunsa sample stock hai?", "Mera is mahine ka expense CSV do", "Is mahine ka newsletter likho"],
  Manager: ["Team ka sample stock dikhao", "Mere team ka expense CSV do", "Team is mahine kaisi chal rahi hai?", "Is mahine ka team newsletter likho"],
  Admin: ["Company ka sample stock dikhao", "Is mahine ka expense report CSV do", "Company is mahine kaisi chal rahi hai?", "Is mahine ka company newsletter likho"],
};

function useDismiss(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && close();
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

const LEGACY_TYPES = { tour_plan_draft: "TOUR_PLAN_WIDGET", csv_report: "CSV_EXPORT", newsletter: "NEWSLETTER_WIDGET", inventory: "INVENTORY_WIDGET" };

function AssistantMessage({ message, conversationId, onPatchPayload }) {
  const rawType = message.metadata?.type || "text";
  const type = LEGACY_TYPES[rawType] || rawType;
  const payload = message.metadata?.payload;
  return (
    <div className="ai-row">
      <span className="ai-avatar" aria-hidden="true"><Sparkles /></span>
      <div className="ai-assistant-body">
        {message.content && (
          <div className="ai-bubble">
            <Markdown text={message.content} />
          </div>
        )}
        {type === "TOUR_PLAN_WIDGET" && payload && (
          <TourPlanDraftCard
            payload={payload}
            conversationId={conversationId}
            messageId={message._id}
            onSubmitted={(submitted) => onPatchPayload(message._id, { submitted })}
          />
        )}
        {type === "CSV_EXPORT" && payload && <CsvReportCard payload={payload} />}
        {type === "NEWSLETTER_WIDGET" && payload && <NewsletterCard payload={payload} />}
        {type === "INVENTORY_WIDGET" && payload && <InventoryCard payload={payload} />}
        <time className="ai-time" dateTime={message.timestamp}>{fmtTime(message.timestamp)}</time>
      </div>
    </div>
  );
}

export default function Assistant() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [failed, setFailed] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const feedRef = useRef(null);
  const inputRef = useRef(null);
  const requestRef = useRef(0);
  const closeHistory = useCallback(() => setHistoryOpen(false), []);
  const historyRef = useDismiss(historyOpen, closeHistory);

  const { data: history = [], isLoading: historyLoading } = useQuery({
    queryKey: ["ai-conversations"],
    queryFn: async () => (await api.get("/ai-chat/conversations")).data,
  });

  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, sending, failed, loadingConversation]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    // Grow only when the text no longer fits; never collapse to "auto" while typing (that made the page jump).
    if (!draft) { el.style.height = ""; el.style.overflowY = "hidden"; return; }
    if (el.scrollHeight > el.clientHeight + 1) {
      el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
      el.style.overflowY = el.scrollHeight > 140 ? "auto" : "hidden";
    } else if (el.scrollHeight <= 46 && !draft.includes("\n")) { el.style.height = ""; el.style.overflowY = "hidden"; }
  }, [draft]);

  function newChat() {
    requestRef.current++;
    setConversationId(null);
    setMessages([]);
    setFailed(null);
    setSending(false);
    setDraft("");
    setHistoryOpen(false);
    inputRef.current?.focus();
  }

  async function openConversation(id) {
    setHistoryOpen(false);
    if (id === conversationId) return;
    const ticket = ++requestRef.current;
    setConversationId(id);
    setMessages([]);
    setFailed(null);
    setSending(false);
    setLoadingConversation(true);
    try {
      const { data } = await api.get(`/ai-chat/conversations/${id}`);
      if (requestRef.current === ticket) setMessages(data.messages || []);
    } catch (err) {
      if (requestRef.current === ticket) {
        toast.error(errMsg(err, "Could not open that conversation."));
        setConversationId(null);
      }
    } finally {
      if (requestRef.current === ticket) setLoadingConversation(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api.delete(`/ai-chat/conversations/${toDelete._id}`);
      if (toDelete._id === conversationId) newChat();
      queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
      toast.success("Conversation deleted.");
      setToDelete(null);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setDeleting(false);
    }
  }

  async function send(text, { retry = false } = {}) {
    const content = text.trim();
    if (!content || sending || loadingConversation) return;

    const ticket = ++requestRef.current;
    setSending(true);
    setFailed(null);
    if (!retry) {
      setMessages((prev) => [...prev, { _id: `local-${Date.now()}`, role: "user", content, metadata: { type: "text" }, timestamp: new Date().toISOString() }]);
      setDraft("");
    }

    try {
      const { data } = await api.post("/ai-chat/message", { message: content, conversationId });
      if (requestRef.current !== ticket) return;
      setConversationId(data.conversationId);
      setMessages((prev) => [...prev, data.message]);
      queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
    } catch (err) {
      if (requestRef.current !== ticket) return;
      const returnedId = err?.response?.data?.conversationId;
      if (returnedId) {
        setConversationId(returnedId);
        queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
      }
      setFailed({ text: content, message: errMsg(err, "The assistant could not reply.") });
    } finally {
      if (requestRef.current === ticket) setSending(false);
    }
  }

  function patchPayload(messageId, patch) {
    setMessages((prev) =>
      prev.map((m) => (m._id === messageId ? { ...m, metadata: { ...m.metadata, payload: { ...m.metadata?.payload, ...patch } } } : m))
    );
  }

  function onKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  }

  const suggestions = SUGGESTIONS[user?.role] || SUGGESTIONS.MR;
  const empty = !loadingConversation && messages.length === 0 && !sending;

  return (
    <div className="page">
      <div className="card ai-shell">
        <header className="ai-head">
          <div className="ai-head-title">
            <span className="ai-card-ico"><Sparkles aria-hidden="true" /></span>
            <div>
              <h1>AI Assistant</h1>
              <span>Ask about visits, contacts and reports</span>
            </div>
          </div>

          <div className="ai-head-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={newChat}>
              <Plus /> <span className="ai-btn-label">New Chat</span>
            </button>

            <div className="popover-wrap" ref={historyRef}>
              <button type="button" className="btn btn-neutral btn-sm" aria-haspopup="menu" aria-expanded={historyOpen} onClick={() => setHistoryOpen((o) => !o)}>
                <History /> <span className="ai-btn-label">Chat History</span> <ChevronDown />
              </button>
              {historyOpen && (
                <div className="popover ai-history" role="menu">
                  <div className="popover-head">
                    <strong>Chat history</strong>
                    <span>{history.length ? `${history.length} conversation${history.length > 1 ? "s" : ""}` : "Nothing here yet"}</span>
                  </div>
                  <div className="popover-sep" />
                  <div className="ai-history-list">
                    {historyLoading && <div className="popover-empty">Loading…</div>}
                    {!historyLoading && history.length === 0 && <div className="popover-empty">Your past conversations will appear here.</div>}
                    {history.map((c) => (
                      <div key={c._id} className={`ai-history-item ${c._id === conversationId ? "active" : ""}`}>
                        <button type="button" role="menuitem" onClick={() => openConversation(c._id)}>
                          <MessageSquare aria-hidden="true" />
                          <span>
                            <strong>{c.title}</strong>
                            <small>{timeAgo(c.updatedAt)}</small>
                          </span>
                        </button>
                        <button type="button" className="ai-history-del" aria-label={`Delete ${c.title}`} title="Delete" onClick={() => { setToDelete(c); setHistoryOpen(false); }}>
                          <Trash2 />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="ai-feed" ref={feedRef} aria-live="polite">
          {loadingConversation && <div className="ai-state"><Loader2 className="spin" aria-label="Loading conversation" /></div>}

          {empty && (
            <div className="ai-welcome">
              <span className="ai-welcome-ico"><Sparkles aria-hidden="true" /></span>
              <h2>Hi {user?.name?.split(" ")[0] || "there"}, how can I help?</h2>
              <p>Try one of these, or type your own question.</p>
              <div className="chips" style={{ justifyContent: "center" }}>
                {suggestions.map((s) => (
                  <button key={s} type="button" className="chip" onClick={() => send(s)}>{s}</button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) =>
            m.role === "user" ? (
              <div className="ai-row mine" key={m._id}>
                <div className="ai-bubble mine">
                  <div className="ai-user-text">{m.content}</div>
                  <time className="ai-time" dateTime={m.timestamp}>{fmtTime(m.timestamp)}</time>
                </div>
              </div>
            ) : (
              <AssistantMessage key={m._id} message={m} conversationId={conversationId} onPatchPayload={patchPayload} />
            )
          )}

          {sending && (
            <div className="ai-row">
              <span className="ai-avatar" aria-hidden="true"><Sparkles /></span>
              <div className="ai-bubble ai-typing" role="status" aria-label="Assistant is typing"><i /><i /><i /></div>
            </div>
          )}

          {failed && (
            <div className="alert alert-error ai-failed" role="alert">
              <AlertTriangle aria-hidden="true" />
              <span>{failed.message}</span>
              <button type="button" className="btn btn-neutral btn-sm" onClick={() => send(failed.text, { retry: true })}>Try again</button>
            </div>
          )}
        </div>

        <div className="ai-compose">
          <textarea
            ref={inputRef}
            className="chat-input"
            rows={1}
            value={draft}
            maxLength={2000}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask the assistant…"
            aria-label="Message the assistant"
          />
          <button type="button" className="btn btn-primary chat-send" onClick={() => send(draft)} disabled={!draft.trim() || sending || loadingConversation} aria-label="Send message">
            {sending ? <Loader2 className="spin" /> : <Send />}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete conversation?"
        message={toDelete ? `"${toDelete.title}" will be permanently removed from your history.` : ""}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => !deleting && setToDelete(null)}
      />
    </div>
  );
}

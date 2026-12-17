import React, { useEffect, useLayoutEffect, useRef } from "react";
import { ArrowLeft, Send, MessageSquare, Loader2 } from "lucide-react";
import { Avatar, EmptyState } from "../ui.jsx";
import { roleBadge } from "./ContactList.jsx";
import { fmtDate, fmtTime } from "../../utils/format.js";

function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return fmtDate(d);
}

export default function ChatThread({ contact, messages, pending, loading, error, draft, onDraft, onSend, sending, onBack }) {
  const feedRef = useRef(null);
  const inputRef = useRef(null);
  const stickRef = useRef(true);
  const lastId = messages[messages.length - 1]?.id;

  function scrollToBottom() {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }

  function onScroll() {
    const el = feedRef.current;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  useEffect(() => {
    stickRef.current = true;
    scrollToBottom();
    inputRef.current?.focus({ preventScroll: true });
  }, [contact.id]);

  useLayoutEffect(() => {
    if (stickRef.current) scrollToBottom();
  }, [lastId, messages.length, pending.length]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (!draft) { el.style.height = ""; el.style.overflowY = "hidden"; return; }
    if (el.scrollHeight > el.clientHeight + 1) {
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
      el.style.overflowY = el.scrollHeight > 120 ? "auto" : "hidden";
    } else if (el.scrollHeight <= 46 && !draft.includes("\n")) { el.style.height = ""; el.style.overflowY = "hidden"; }
  }, [draft]);

  function submit() {
    stickRef.current = true;
    onSend();
  }

  function onKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  let lastDay = null;
  const empty = !loading && !error && messages.length === 0 && pending.length === 0;

  return (
    <section className="chat-main" aria-label={`Conversation with ${contact.name}`}>
      <header className="chat-head">
        <button type="button" className="icon-btn chat-back" onClick={onBack} aria-label="Back to conversations">
          <ArrowLeft />
        </button>
        <Avatar name={contact.name} />
        <div className="chat-head-body">
          <div className="who-name">
            {contact.name}{" "}
            <span className={`badge badge-sq ${roleBadge[contact.role] || "badge-muted"}`}>{contact.role}</span>
          </div>
          <div className="who-sub">{[contact.territory, contact.employeeCode].filter(Boolean).join(" • ") || "No territory assigned"}</div>
        </div>
      </header>

      <div className="chat-feed" ref={feedRef} onScroll={onScroll}>
        {loading && <div className="chat-state"><Loader2 className="spin" aria-label="Loading messages" /></div>}
        {error && <div className="chat-state chat-error" role="alert">{error}</div>}
        {empty && (
          <EmptyState icon={MessageSquare} title={`Say hello to ${contact.name.split(" ")[0]}`} text="Messages in this conversation are visible only to the two of you." />
        )}

        {messages.map((m) => {
          const label = dayLabel(m.createdAt);
          const showDay = label !== lastDay;
          lastDay = label;
          return (
            <React.Fragment key={m.id}>
              {showDay && <div className="chat-day"><span>{label}</span></div>}
              <div className={`msg-row ${m.isMine ? "mine" : ""}`}>
                <div className="msg-bubble">
                  <div className="msg-meta">
                    {!m.isMine && <strong>{m.senderName}</strong>}
                    <time dateTime={m.createdAt}>{fmtTime(m.createdAt)}</time>
                  </div>
                  <div className="msg-text">{m.content}</div>
                </div>
              </div>
            </React.Fragment>
          );
        })}

        {pending.map((p) => (
          <div className="msg-row mine" key={p.tempId}>
            <div className="msg-bubble pending">
              <div className="msg-meta"><span>Sending…</span></div>
              <div className="msg-text">{p.content}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="chat-compose">
        <textarea
          ref={inputRef}
          className="chat-input"
          rows={1}
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Type a message…"
          aria-label="Message"
          maxLength={4000}
        />
        <button type="button" className="btn btn-primary chat-send" onClick={submit} disabled={!draft.trim() || sending} aria-label="Send message">
          {sending ? <Loader2 className="spin" /> : <Send />}
        </button>
      </div>
    </section>
  );
}

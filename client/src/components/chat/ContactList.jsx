import React from "react";
import { Search, MessageSquare } from "lucide-react";
import { Avatar, EmptyState } from "../ui.jsx";
import { timeAgo } from "../../utils/format.js";

export const roleBadge = { Admin: "badge-ok", Manager: "badge-warn", MR: "badge-muted" };

function previewFor(contact, currentUserId) {
  if (!contact.lastMessage) return [contact.territory, contact.employeeCode].filter(Boolean).join(" • ") || "Start a conversation";
  const mine = contact.lastMessage.senderId && String(contact.lastMessage.senderId) === String(currentUserId);
  return `${mine ? "You: " : ""}${contact.lastMessage.content}`;
}

export default function ContactList({ contacts, activeId, search, onSearch, onSelect, loading, error, currentUserId }) {
  return (
    <aside className="chat-side" aria-label="Team members">
      <div className="chat-side-head">
        <div className="input-group search">
          <Search className="lead" aria-hidden="true" />
          <input
            className="input"
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search name, role or territory"
            aria-label="Search team members"
          />
        </div>
      </div>

      <div className="chat-list">
        {loading &&
          [0, 1, 2, 3].map((i) => (
            <div className="chat-item" key={i}>
              <span className="skeleton" style={{ width: 40, height: 40, borderRadius: "50%" }} />
              <span className="skeleton" style={{ width: `${70 - i * 8}%`, height: 14 }} />
            </div>
          ))}

        {!loading && error && <div className="popover-empty">{error}</div>}

        {!loading && !error && contacts.length === 0 && (
          <EmptyState icon={MessageSquare} title="No team members found" text="Try a different name, role or territory." />
        )}

        {contacts.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`chat-item ${c.id === activeId ? "active" : ""}`}
            aria-current={c.id === activeId ? "true" : undefined}
            onClick={() => onSelect(c)}
          >
            <Avatar name={c.name} />
            <span className="chat-item-body">
              <span className="chat-item-top">
                <span className={`chat-item-name ${c.unreadCount > 0 ? "unread" : ""}`}>{c.name}</span>
                <span className={`badge badge-sq ${roleBadge[c.role] || "badge-muted"}`}>{c.role}</span>
              </span>
              <span className={`chat-item-preview ${c.unreadCount > 0 ? "unread" : ""}`}>{previewFor(c, currentUserId)}</span>
            </span>
            <span className="chat-item-meta">
              {c.lastMessage && <span className="chat-item-time">{timeAgo(c.lastMessage.createdAt)}</span>}
              {c.unreadCount > 0 && <b className="unread-pill" aria-label={`${c.unreadCount} unread`}>{c.unreadCount > 99 ? "99+" : c.unreadCount}</b>}
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react";
import api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../components/Toast.jsx";
import { PageHeader, EmptyState } from "../components/ui.jsx";
import ContactList from "../components/chat/ContactList.jsx";
import ChatThread from "../components/chat/ChatThread.jsx";
import { errMsg } from "../utils/format.js";

const POLL_MS = 3500;

function mergeMessages(prev, incoming) {
  const byId = new Map(prev.map((m) => [m.id, m]));
  incoming.forEach((m) => byId.set(m.id, m));
  return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || a.id - b.id);
}

export default function Messages() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState([]);
  const activeIdRef = useRef(null);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const usersQuery = useQuery({
    queryKey: ["chat-users"],
    queryFn: async () => (await api.get("/chat/users")).data,
    refetchInterval: 8000,
  });
  const contacts = usersQuery.data || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => [c.name, c.role, c.territory, c.employeeCode].join(" ").toLowerCase().includes(q));
  }, [contacts, search]);

  const activeContact = contacts.find((c) => c.id === activeId) || null;

  const messagesKey = ["chat-messages", conversationId];
  const messagesQuery = useQuery({
    queryKey: messagesKey,
    enabled: Boolean(conversationId),
    refetchInterval: POLL_MS,
    queryFn: async () => {
      const prev = qc.getQueryData(messagesKey) || [];
      const { data } = await api.get(`/chat/conversations/${conversationId}/messages`, { params: { limit: prev.length ? 20 : 60 } });
      return mergeMessages(prev, data);
    },
  });
  const messages = messagesQuery.data || [];

  // Opening a chat (or receiving a message while it is open) marks it as read.
  const activeUnread = activeContact?.unreadCount || 0;
  useEffect(() => {
    if (!conversationId || activeUnread === 0) return;
    api.post(`/chat/conversations/${conversationId}/read`).then(() => {
      qc.invalidateQueries({ queryKey: ["chat-users"] });
      qc.invalidateQueries({ queryKey: ["chat-unread"] });
    }).catch(() => {});
  }, [conversationId, activeUnread, messages.length]);

  function selectContact(contact) {
    if (contact.id === activeId) return;
    setActiveId(contact.id);
    setConversationId(contact.conversationId || null);
    setDraft("");
  }

  async function handleSend() {
    const content = draft.trim();
    if (!content || sending || !activeId) return;

    const recipientId = activeId;
    const tempId = `tmp-${Date.now()}`;
    setSending(true);
    setDraft("");
    setPending((p) => [...p, { tempId, recipientId, content }]);

    try {
      let convId = conversationId;
      if (!convId) {
        const { data } = await api.post("/chat/conversations", { recipientId });
        convId = data.conversationId;
        if (activeIdRef.current === recipientId) setConversationId(convId);
      }
      const { data: saved } = await api.post(`/chat/conversations/${convId}/messages`, { content });
      qc.setQueryData(["chat-messages", convId], (old = []) => mergeMessages(old, [saved]));
      qc.invalidateQueries({ queryKey: ["chat-users"] });
    } catch (err) {
      toast.error(errMsg(err, "Message could not be sent."));
      if (activeIdRef.current === recipientId) setDraft((d) => d || content);
    } finally {
      setPending((p) => p.filter((x) => x.tempId !== tempId));
      setSending(false);
    }
  }

  const visiblePending = pending.filter((p) => p.recipientId === activeId);
  const threadError = messagesQuery.isError && messages.length === 0 ? errMsg(messagesQuery.error) : "";

  return (
    <div className="page">
      <div className="chat-page-head">
        <PageHeader title="Team Chat" subtitle="Message anyone on the team — admins, managers and representatives." />
      </div>

      <div className={`card chat-shell ${activeContact ? "chat-open" : ""}`}>
        <ContactList
          contacts={filtered}
          activeId={activeId}
          search={search}
          onSearch={setSearch}
          onSelect={selectContact}
          loading={usersQuery.isLoading}
          error={usersQuery.isError ? errMsg(usersQuery.error) : ""}
          currentUserId={user?.id}
        />

        {activeContact ? (
          <ChatThread
            contact={activeContact}
            messages={messages}
            pending={visiblePending}
            loading={Boolean(conversationId) && messagesQuery.isLoading}
            error={threadError}
            draft={draft}
            onDraft={setDraft}
            onSend={handleSend}
            sending={sending}
            onBack={() => setActiveId(null)}
          />
        ) : (
          <section className="chat-main chat-placeholder">
            <EmptyState icon={MessageSquare} title="Select a conversation" text="Pick a team member on the left to start or continue a chat." />
          </section>
        )}
      </div>
    </div>
  );
}

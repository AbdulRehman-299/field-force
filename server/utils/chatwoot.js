const REQUEST_TIMEOUT_MS = 10000;
const PAGE_SIZE = 20;
const MAX_PAGES = 5;

export class ChatwootError extends Error {
  constructor(message, status = 502, upstreamStatus = null) {
    super(message);
    this.name = "ChatwootError";
    this.status = status;
    this.upstreamStatus = upstreamStatus;
  }
}

function getConfig() {
  const config = {
    baseUrl: (process.env.CHATWOOT_BASE_URL || "").replace(/\/+$/, ""),
    accountId: process.env.CHATWOOT_ACCOUNT_ID,
    token: process.env.CHATWOOT_API_ACCESS_TOKEN,
    inboxId: Number(process.env.CHATWOOT_INBOX_ID),
  };
  const missing = [];
  if (!config.baseUrl) missing.push("CHATWOOT_BASE_URL");
  if (!config.accountId) missing.push("CHATWOOT_ACCOUNT_ID");
  if (!config.token) missing.push("CHATWOOT_API_ACCESS_TOKEN");
  if (!config.inboxId) missing.push("CHATWOOT_INBOX_ID");
  if (missing.length) {
    throw new ChatwootError(`Chat service is not configured (missing ${missing.join(", ")})`, 503);
  }
  return config;
}

function mapStatus(upstream) {
  if (upstream === 404) return 404;
  if (upstream === 429) return 503;
  return 502;
}

async function request(method, path, { body, query } = {}) {
  const { baseUrl, accountId, token } = getConfig();
  const url = new URL(`${baseUrl}/api/v1/accounts/${accountId}${path}`);
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, v);
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", api_access_token: token },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw new ChatwootError("Chat service timed out. Please try again.", 504);
    throw new ChatwootError("Could not reach the chat service.", 502);
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new ChatwootError("Chat service rejected the API credentials.", 502, res.status);
    }
    const detail = data?.message || data?.error || `HTTP ${res.status}`;
    throw new ChatwootError(`Chat service error: ${detail}`, mapStatus(res.status), res.status);
  }
  return data;
}

async function findContact(user) {
  const data = await request("GET", "/contacts/search", { query: { q: user.email } });
  const list = data?.payload || [];
  const contact = list.find((c) => c.identifier === String(user._id) || c.email === user.email);
  if (!contact) throw new ChatwootError("Chat contact already exists but could not be matched.", 502);
  return contact;
}

/** Returns the Chatwoot contact id and the contact's source id inside our inbox, creating either if needed. */
export async function ensureContact(user) {
  const { inboxId } = getConfig();
  let contact;
  let sourceId;

  try {
    const data = await request("POST", "/contacts", {
      body: {
        inbox_id: inboxId,
        name: user.name,
        email: user.email,
        identifier: String(user._id),
        custom_attributes: { role: user.role, territory: user.territory || "", employeeCode: user.employeeCode || "" },
      },
    });
    const payload = data?.payload;
    contact = payload?.contact || payload;
    sourceId = payload?.contact_inbox?.source_id;
  } catch (err) {
    if (err.upstreamStatus !== 422) throw err;
    contact = await findContact(user);
  }

  if (!contact?.id) throw new ChatwootError("Chat service returned an unexpected contact response.", 502);

  if (!sourceId) {
    sourceId = contact.contact_inboxes?.find((ci) => ci.inbox?.id === inboxId)?.source_id;
  }
  if (!sourceId) {
    const ci = await request("POST", `/contacts/${contact.id}/contact_inboxes`, { body: { inbox_id: inboxId } });
    sourceId = ci?.source_id;
  }
  if (!sourceId) throw new ChatwootError("Chat service did not return a contact source id.", 502);

  return { contactId: contact.id, sourceId: String(sourceId) };
}

export async function createConversation({ contactId, sourceId, customAttributes }) {
  const { inboxId } = getConfig();
  const data = await request("POST", "/conversations", {
    body: {
      inbox_id: inboxId,
      contact_id: contactId,
      source_id: sourceId,
      status: "open",
      custom_attributes: customAttributes,
    },
  });
  if (!data?.id) throw new ChatwootError("Chat service returned an unexpected conversation response.", 502);
  return data;
}

/** Newest `limit` visible messages of a conversation, oldest first. */
export async function fetchMessages(conversationId, limit = PAGE_SIZE) {
  let collected = [];
  let before;

  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await request("GET", `/conversations/${conversationId}/messages`, { query: { before } });
    const batch = data?.payload || [];
    collected = [...batch, ...collected];
    const visible = collected.filter(isVisibleMessage);
    if (visible.length >= limit || batch.length < PAGE_SIZE) break;
    before = batch[0].id;
  }
  return collected.filter(isVisibleMessage).slice(-limit);
}

export async function sendMessage(conversationId, { content, contentAttributes }) {
  return request("POST", `/conversations/${conversationId}/messages`, {
    body: { content, message_type: "outgoing", private: false, content_attributes: contentAttributes },
  });
}

function isVisibleMessage(m) {
  const type = m.message_type;
  const isChat = type === 0 || type === 1 || type === "incoming" || type === "outgoing";
  return isChat && !m.private && Boolean(m.content);
}

const DEFAULT_TIMEOUT_MS = 60000;
const CARD_TYPES = ["text", "tour_plan_draft", "csv_report"];

export class N8nError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "N8nError";
    this.status = status;
  }
}

export function isN8nConfigured() {
  return Boolean(process.env.N8N_WEBHOOK_URL);
}

/** Accepts the shapes n8n commonly returns (object, one-item array, AI Agent `output`) and returns { content, type, payload }. */
export function normalizeN8nResponse(data) {
  const body = Array.isArray(data) ? data[0] : data;
  if (typeof body === "string") return { content: body, type: "text", payload: null };
  if (!body || typeof body !== "object") return { content: "", type: "text", payload: null };

  const card = body.card && typeof body.card === "object" ? body.card : {};
  const type = card.type || body.type || body.metadata?.type;
  const payload = card.payload ?? body.payload ?? body.metadata?.payload ?? null;
  const content = body.reply ?? body.output ?? body.text ?? body.message ?? body.content ?? "";

  const safeType = CARD_TYPES.includes(type) ? type : "text";
  return {
    content: typeof content === "string" ? content : JSON.stringify(content),
    type: safeType,
    payload: safeType === "text" ? null : payload,
  };
}

export async function callN8n(body) {
  const timeout = Number(process.env.N8N_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const headers = { "Content-Type": "application/json" };
  if (process.env.N8N_WEBHOOK_SECRET) headers["x-webhook-secret"] = process.env.N8N_WEBHOOK_SECRET;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  let res;
  try {
    res = await fetch(process.env.N8N_WEBHOOK_URL, { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal });
  } catch (err) {
    if (err.name === "AbortError") throw new N8nError("The AI assistant took too long to respond. Please try again.", 504);
    throw new N8nError("Could not reach the AI assistant workflow.", 502);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) throw new N8nError(`The AI assistant workflow returned an error (HTTP ${res.status}).`, 502);

  const text = await res.text();
  try {
    return normalizeN8nResponse(text ? JSON.parse(text) : null);
  } catch {
    return normalizeN8nResponse(text);
  }
}

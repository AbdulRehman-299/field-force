const DEFAULT_TIMEOUT_MS = 60000;
const ACTION_TYPES = {
  INVENTORY_WIDGET: "INVENTORY_WIDGET",
  TOUR_PLAN_WIDGET: "TOUR_PLAN_WIDGET",
  CSV_EXPORT: "CSV_EXPORT",
  NEWSLETTER_WIDGET: "NEWSLETTER_WIDGET",
  // names used by the first version of the assistant
  INVENTORY: "INVENTORY_WIDGET",
  TOUR_PLAN_DRAFT: "TOUR_PLAN_WIDGET",
  CSV_REPORT: "CSV_EXPORT",
  NEWSLETTER: "NEWSLETTER_WIDGET",
};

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

/**
 * Accepts every shape n8n commonly returns (object, one-item array, AI Agent `output`, plain string) and returns
 * { content, action } where action is { type, payload } or null. `{ reply }` alone keeps working.
 */
export function normalizeN8nResponse(data) {
  const body = Array.isArray(data) ? data[0] : data;
  if (typeof body === "string") return { content: body, action: null };
  if (!body || typeof body !== "object") return { content: "", action: null };

  const raw = body.action || body.card || (body.type && body.payload ? { type: body.type, payload: body.payload } : null) || (body.metadata?.type ? body.metadata : null);
  const type = raw && ACTION_TYPES[String(raw.type || "").toUpperCase()];
  const content = body.reply ?? body.output ?? body.text ?? body.message ?? body.content ?? "";

  return {
    content: typeof content === "string" ? content : JSON.stringify(content),
    action: type && raw.payload && typeof raw.payload === "object" ? { type, payload: raw.payload } : null,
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

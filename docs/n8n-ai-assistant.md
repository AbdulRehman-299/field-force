# AI Assistant (n8n) — integration guide

The `/assistant` page talks to the Express server, and the server forwards each message to one n8n **Webhook** workflow.
n8n runs the AI agent and calls back into FieldForce through the `/api/ai-tools/*` endpoints using the **requesting user's own JWT**,
so an MR only ever sees MR data, a Manager only team data, and only an Admin can export reports.

```
Browser ──POST /api/ai-chat/message──▶ Express ──POST N8N_WEBHOOK_URL──▶ n8n (AI Agent)
                                          ▲                                   │
                                          └──── JSON reply (+ optional card) ◀┘
                                                n8n tools ──GET /api/ai-tools/* (Bearer <user token>)──▶ Express
```

## 1. Server setup
Add to `server/.env` (see `server/.env.example`):

| Key | Purpose |
|---|---|
| `N8N_WEBHOOK_URL` | Production URL of the n8n Webhook node (POST). Empty = assistant shows a "not connected yet" reply. |
| `N8N_WEBHOOK_SECRET` | Optional. Sent as header `x-webhook-secret`; check it in the first n8n node. |
| `N8N_TIMEOUT_MS` | Optional. Default 60000. |

## 2. What n8n receives (POST body)
```json
{
  "message": "Which doctors am I overdue to visit?",
  "conversationId": "665f…",
  "userId": "665a…",
  "role": "MR",
  "token": "<user JWT>",
  "userName": "Sarah Chen",
  "territory": "Gulberg & Model Town",
  "today": "2026-12-08",
  "history": [{ "role": "user", "content": "…" }, { "role": "assistant", "content": "…" }]
}
```
Use `conversationId` as the session id of the agent's memory node (or build the context from `history`).
Roles are exactly `MR`, `Manager`, `Admin`.

## 3. What n8n must return (Respond to Webhook, JSON)
```json
{ "reply": "markdown text shown in the chat" }
```
To attach an interactive card, add `card`:
```json
{ "reply": "Here is a suggested plan…", "card": { "type": "tour_plan_draft", "payload": { … } } }
```
`type` is `text` (default), `tour_plan_draft` or `csv_report`. The server also accepts `output`, `text` or `message` instead of `reply`,
and a one-item array (what many n8n nodes emit). **Do not let the LLM write the card.** The tool endpoints below already return a
ready-made `card` object — copy it straight into the response with a Code node.

## 4. Tools (n8n "HTTP Request Tool" nodes)
Base URL = your FieldForce backend, e.g. `https://your-backend/api`. On every tool set header
`Authorization: Bearer {{ $('Webhook').item.json.body.token }}`.

| Tool | Request | Who | Notes |
|---|---|---|---|
| Search | `GET /ai-tools/search?q=<text>` | all roles | Searches contacts, visits, products, tour plans. MR: own visits/plans and contacts in own territory; Manager: team; Admin: everything. `q` ≥ 2 chars. |
| Overdue visits | `GET /ai-tools/overdue-visits?limit=8&perDay=4` | MR only | Never-visited contacts first, then most days since last visit. Skips contacts already in an open plan. Returns suggested weekday dates + 1-hour slots and a ready `card` (`tour_plan_draft`). |
| Export report | `GET /ai-tools/export-report?type=visits\|expenses\|sales&from=YYYY-MM-DD&to=YYYY-MM-DD` | Admin only (403 otherwise) | Returns `summary`, `filename`, `rowCount` and a ready `card` (`csv_report`). Defaults: this month to today, max 366 days. |

`export-report` extras: `&format=csv` streams the real file (UTF-8 BOM, CRLF); `&includeCsv=true` adds the raw `csv` string to the JSON
(off by default so large reports do not flood the model's context). The chat card's **Download CSV** button calls `format=csv` itself with the
logged-in user's token, so the file never passes through the LLM.

## 5. Card payloads
`tour_plan_draft` (MR): `{ title, stops: [{ contactId, contactName, contactType, territory, date: "YYYY-MM-DD", timeSlot, purpose, notes }] }`.
The card is editable; **Submit Tour Plan Request** calls the existing `POST /api/tourplans` (one plan per month) then
`PUT /api/tourplans/:id { status: "Pending" }`, so territory and past-date rules and manager notifications apply as usual.
`timeSlot`, `purpose` and `notes` are stored on each tour-plan entry.

`csv_report` (Admin): `{ reportType, title, from, to, filename, rowCount, stats: [{ label, value }] }`.

## 6. Minimal workflow
1. **Webhook** (POST, respond via *Respond to Webhook*) → 2. **IF** `x-webhook-secret` matches (optional) →
3. **AI Agent** (chat model + memory keyed by `conversationId`; system prompt includes `role`, `userName`, `today`) with the three HTTP tools above →
4. **Code** node: if a tool returned a `card`, output `{ reply: <agent text>, card }`, else `{ reply: <agent text> }` →
5. **Respond to Webhook** (JSON).

Tip for the system prompt: "Only call export-report when role is Admin. Only call overdue-visits when role is MR. After a tool returns a card, summarise it in one or two sentences and do not repeat every row."

## 7. Security notes
- The user's JWT is passed to n8n so tools run with that user's permissions. Host n8n yourself or on a trusted plan and keep the webhook URL secret.
- Tool endpoints are read-only. Nothing is written to FieldForce data except when the user presses Submit on a tour-plan card.
- `POST /api/ai-chat/message` is rate limited to 20 requests/minute per IP.

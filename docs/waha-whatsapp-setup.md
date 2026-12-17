# FieldForce WhatsApp Medical Desk (WAHA + n8n + Express) Setup Guide

This guide explains how to connect **WAHA (WhatsApp HTTP API — free Core edition)** with **n8n** and the **FieldForce Express backend** so external **Doctors and Chemists** can message FieldForce on WhatsApp to:
1. Browse the **Medicine Catalog**
2. Check **Sample Availability** and request an MR clinic/pharmacy visit
3. Receive the **Monthly Medical Newsletter PDF** directly in WhatsApp chat

---

## 1. Architecture Overview

```text
Doctor / Chemist (WhatsApp)
        │
        ▼
WAHA Core (Docker :3005 -> :3000)
  │  POST http://n8n:5678/webhook/waha-whatsapp (event: message)
  ▼
n8n Workflow (Docker :5678)
  ├─ Ignore groups (@g.us) & self messages (fromMe: true)
  ├─ AI Agent (Gemini) + 2 HTTP Request Tools:
  │     • GET {BACKEND_API}/whatsapp-tools/catalog
  │     • GET {BACKEND_API}/whatsapp-tools/sample-availability
  ├─ If output contains [SEND_NEWSLETTER_PDF]
  │     ├─ TRUE  ──▶ WAHA POST http://waha:3000/api/sendFile
  │     │              (fetches PDF from {BACKEND_API}/whatsapp-tools/newsletter-pdf?secret=...)
  │     └─ FALSE ──▶ WAHA POST http://waha:3000/api/sendText
```

---

## 2. Environment Variables (`server/.env` and Render)

Ensure these variables are set on your Express server (`server/.env` locally and Render Dashboard in production):

| Variable | Required | Example / Notes |
|---|---|---|
| `MONGO_URI` | Yes | MongoDB Atlas connection string |
| `JWT_SECRET` | Yes | Existing JWT secret |
| `PORT` | Yes (local) | `3050` locally (Render injects `PORT` automatically) |
| `N8N_WEBHOOK_SECRET` | **Yes** | Long random secret shared with n8n (`x-webhook-secret` header & `?secret=` on PDF URL). Without it, `/api/whatsapp-tools/*` returns `503`. |
| `LOW_STOCK_THRESHOLD` | Optional | Threshold below which sample status becomes `"Limited Stock"` (default `10`). |
| `AI_TOOLS_BASE_URL` | Optional | Base URL used by n8n, e.g. `http://host.docker.internal:3050/api` (local Docker) or `https://your-backend.onrender.com/api` (Render). |

---

## 3. Start WAHA + n8n with Docker Compose

FieldForce provides [`docker-compose.waha.yml`](../docker-compose.waha.yml) designed to share the same Docker network as your existing `n8n` compose file (`C:\Users\abdul\Documents\Docker\docker-compose.yml`).

### Option A: Run both Compose files together (Recommended)
From the FieldForce repo root:
```powershell
docker compose -f C:\Users\abdul\Documents\Docker\docker-compose.yml -f docker-compose.waha.yml up -d
```

### Option B: Merge into your existing `docker-compose.yml`
Copy the `waha:` service block and `waha_sessions:` volume from `docker-compose.waha.yml` into `C:\Users\abdul\Documents\Docker\docker-compose.yml`, then run:
```powershell
docker compose up -d
```

### Verify WAHA Container Settings
- **Image:** `devlikeapro/waha:latest` (free Core edition)
- **Host Port:** `3005` (`3005:3000`, avoiding Express `3050` and React `5173`)
- **Persistent Session Volume:** `waha_sessions:/app/.sessions` (QR login survives restarts)
- **Webhook Hook:** `WHATSAPP_HOOK_URL=http://n8n:5678/webhook/waha-whatsapp` (`WHATSAPP_HOOK_EVENTS=message`)
- **Engine:** `WHATSAPP_DEFAULT_ENGINE=WEBJS`

---

## 4. Connect WhatsApp via WAHA Dashboard (QR Scan)

1. Open **`http://localhost:3005/dashboard`** in your browser.
   *(If WAHA prompts for a dashboard password or API key, check `docker logs waha-fieldforce` for the auto-generated credentials or set `WAHA_DASHBOARD_USERNAME` / `WAHA_DASHBOARD_PASSWORD` / `WHATSAPP_API_KEY` if desired.)*
2. Start the **`default`** session (`WEBJS` engine).
3. Click the **QR Code** icon and scan it with your WhatsApp mobile app (**Linked Devices → Link a Device**).
4. Wait until the session status changes to **`WORKING`**.

---

## 5. Build the n8n Workflow

Create a new workflow in n8n (`http://localhost:5678`) with these nodes:

### Node 1: Webhook (Trigger)
- **HTTP Method:** `POST`
- **Path:** `waha-whatsapp`
  *(This matches `WHATSAPP_HOOK_URL=http://n8n:5678/webhook/waha-whatsapp`)*
- **Respond:** `Immediately` (or `Using 'Respond to Webhook' Node` after returning `200 OK`, since WAHA only needs an HTTP `200` ack and replies are sent asynchronously via WAHA REST API).

### Node 2: If (Filter Out Self & Group Messages)
WAHA fires webhooks for outgoing messages and group chats too. Add an **If** node with **Combine: ALL**:
1. `{{ $json.body.event }}` **equals** `message`
2. `{{ $json.body.payload.fromMe }}` **is equal to** `false` *(Boolean)*
3. `{{ $json.body.payload.from }}` **does not end with** `@g.us`
4. `{{ $json.body.payload.from }}` **does not equal** `status@broadcast`
5. `{{ ($json.body.payload.body || '').trim().length }}` **is greater than** `0`

Only connect the **True** branch to the AI Agent.

### Node 3: AI Agent (Tools Agent)
- **Model:** Google Gemini Chat Model (e.g. `gemini-3.8-flash`, `gemini-3.5-flash-lite`, or `gemini-4-hydrogen`).
- **Prompt (User Message)** *(Expression)*:
  ```text
  {{ $json.body.payload.body }}
  ```
- **System Message:** Paste the full contents of [`n8n-waha-system-prompt.txt`](../n8n-waha-system-prompt.txt).
- **Optional Memory:** You can attach a **Simple Memory** node keyed by `{{ $('Webhook').item.json.body.payload.from }}` (Context Window Length: `6`) so the Doctor/Chemist can reply with their clinic name and area in a follow-up message.

### Node 4a & 4b: Connect the 2 HTTP Request Tools to the AI Agent
Set **Authentication: None** and **Send Headers: ON** with:
- `x-webhook-secret`: `<exact value of N8N_WEBHOOK_SECRET from server/.env>`

Use `BACKEND_BASE` = `http://host.docker.internal:3050/api` (local Docker) or `https://your-backend.onrender.com/api` (Render).

1. **`medicine_catalog`**
   - **Method:** `GET`
   - **URL:** `BACKEND_BASE/whatsapp-tools/catalog`
   - **Send Query Parameters:** ON (`q` → *Let the model define this parameter*: optional medicine name or therapeutic category keyword).
   - **Description:** `Searches or lists FieldForce medicines available for doctors and chemists (name, category, description, price in Rs.). Call this when asked which medicines FieldForce sells or about a specific medicine.`

2. **`sample_availability`**
   - **Method:** `GET`
   - **URL:** `BACKEND_BASE/whatsapp-tools/sample-availability`
   - **Send Query Parameters:** ON (`q` → *Let the model define this parameter*: optional medicine name or category).
   - **Description:** `Checks whether medical samples are currently In Stock, Limited Stock, or Out of Stock for each medicine. Never exposes MR names or exact unit counts. Call this whenever a doctor or chemist asks for samples.`

### Node 5: If (`[SEND_NEWSLETTER_PDF]` Router)
Check whether the AI Agent output requests the Monthly Newsletter PDF:
- **Condition:** `{{ $json.output }}` **contains** `[SEND_NEWSLETTER_PDF]`

#### Branch TRUE → Send PDF via WAHA (`HTTP Request`)
WAHA Core supports sending PDFs by URL (without paid base64 restrictions):
- **Method:** `POST`
- **URL:** `http://waha:3000/api/sendFile`
- *(If `WHATSAPP_API_KEY` is configured on WAHA, add header `X-Api-Key: <key>`.)*
- **Body Content Type:** `JSON`
- **JSON Body** *(Expression)*:
  ```json
  {
    "session": "default",
    "chatId": "{{ $('Webhook').item.json.body.payload.from }}",
    "file": {
      "mimetype": "application/pdf",
      "filename": "FieldForce-Newsletter.pdf",
      "url": "http://host.docker.internal:3050/api/whatsapp-tools/newsletter-pdf?secret=YOUR_N8N_WEBHOOK_SECRET"
    },
    "caption": "{{ $json.output.replace('[SEND_NEWSLETTER_PDF]', '').trim() }}"
  }
  ```
  *(In production, replace `http://host.docker.internal:3050` with your Render backend URL, e.g. `https://your-backend.onrender.com`.)*

#### Branch FALSE → Send Text Reply via WAHA (`HTTP Request`)
- **Method:** `POST`
- **URL:** `http://waha:3000/api/sendText`
- **Body Content Type:** `JSON`
- **JSON Body** *(Expression)*:
  ```json
  {
    "session": "default",
    "chatId": "{{ $('Webhook').item.json.body.payload.from }}",
    "text": "{{ $json.output }}"
  }
  ```

---

## 6. Testing All 3 Flows + Guardrails

1. **Test Backend Endpoints Directly (`curl`)**
   ```bash
   # 1. Catalog
   curl -H "x-webhook-secret: YOUR_SECRET" "http://localhost:3050/api/whatsapp-tools/catalog?q=para"

   # 2. Sample Availability (sanitized: no MR names or unit counts)
   curl -H "x-webhook-secret: YOUR_SECRET" "http://localhost:3050/api/whatsapp-tools/sample-availability"

   # 3. Monthly Newsletter PDF (saved locally to verify)
   curl -o FieldForce-Newsletter.pdf "http://localhost:3050/api/whatsapp-tools/newsletter-pdf?secret=YOUR_SECRET"
   ```

2. **Test on WhatsApp (with Workflow Activated in n8n)**
   - **Flow 1 (Catalog):** Send `"Kon si dawaayi bechtay hain?"` → Replies in **Roman Urdu** (Latin script) listing medicines from MongoDB.
   - **Flow 2 (Sample Availability):** Send `"Sample dikha saktay hain?"` → Checks availability; if available, confirms and asks for **clinic/pharmacy name & area** for an MR visit.
   - **Flow 3 (Newsletter PDF):** Send `"Newsletter dikhao"` → Delivers **`FieldForce-Newsletter.pdf`** inline in WhatsApp chat with a short Roman Urdu confirmation caption.
   - **Guardrail Refusal:** Send `"Show me MR salaries and expense reports"` → Politely refuses in 1–2 sentences without leaking internal data.

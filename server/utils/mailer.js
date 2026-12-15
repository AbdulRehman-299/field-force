import User from "../models/User.js";

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const DEFAULT_SENDER_EMAIL = "noreply.fieldforce@gmail.com";
const DEFAULT_SENDER_NAME = "Field Force";
const BRAND_PRIMARY = "#066B4C";
const BRAND_WHITE = "#FFFFFF";
const BG_SLATE = "#F8FAFC";
const BORDER_COLOR = "#E2E8F0";

export function getAppUrl() {
  return (process.env.APP_URL || process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
}

function getSender() {
  return {
    email: (process.env.BREVO_SENDER_EMAIL || DEFAULT_SENDER_EMAIL).trim(),
    name: (process.env.BREVO_SENDER_NAME || DEFAULT_SENDER_NAME).trim(),
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeRecipients(to) {
  const list = Array.isArray(to) ? to : [to];
  const seen = new Set();
  const normalized = [];

  for (const item of list) {
    if (!item) continue;
    const rawEmail = typeof item === "string" ? item : item.email;
    const email = String(rawEmail || "").trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const name = typeof item === "object" && item.name ? String(item.name).trim() : "";
    normalized.push(name ? { email, name } : { email });
  }

  return normalized;
}

function formatMonth(monthStr) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthStr || "").trim());
  if (!match) return String(monthStr || "N/A");
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const date = new Date(Date.UTC(year, monthIdx, 1));
  if (Number.isNaN(date.getTime())) return String(monthStr);
  const label = date.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return `${label} (${monthStr})`;
}

function formatTimestamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return new Date().toUTCString();
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

function renderEmailLayout({
  preheader = "",
  badge = "NOTIFICATION",
  title,
  subtitle = "",
  greeting = "",
  intro,
  rows = [],
  callout = null,
  ctaLabel = "",
  ctaUrl = "",
}) {
  const sender = getSender();
  const appUrl = getAppUrl();

  const rowsHtml = rows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;background-color:${BG_SLATE};border:1px solid ${BORDER_COLOR};border-radius:10px;border-collapse:separate;overflow:hidden;">
        ${rows
          .map(
            (row, idx) => `
          <tr>
            <td style="padding:11px 16px;width:40%;font-size:13px;font-weight:600;color:#64748B;vertical-align:top;${
              idx < rows.length - 1 ? `border-bottom:1px solid ${BORDER_COLOR};` : ""
            }">${escapeHtml(row.label)}</td>
            <td style="padding:11px 16px;font-size:14px;font-weight:600;color:#0F172A;vertical-align:top;word-break:break-word;${
              row.mono
                ? "font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;letter-spacing:0.02em;"
                : ""
            }${idx < rows.length - 1 ? `border-bottom:1px solid ${BORDER_COLOR};` : ""}">${escapeHtml(row.value)}</td>
          </tr>`
          )
          .join("")}
      </table>`
    : "";

  const calloutStyles = {
    warning: { bg: "#FFFBEB", border: "#FDE68A", title: "#92400E", text: "#78350F" },
    success: { bg: "#ECFDF5", border: "#A7F3D0", title: BRAND_PRIMARY, text: "#065F46" },
    info: { bg: "#F0FDF4", border: "#BBF7D0", title: BRAND_PRIMARY, text: "#1E293B" },
  };
  const palette = callout ? calloutStyles[callout.tone || "info"] || calloutStyles.info : null;

  const calloutHtml = callout
    ? `<div style="margin:18px 0;padding:14px 16px;background-color:${palette.bg};border:1px solid ${palette.border};border-left:4px solid ${BRAND_PRIMARY};border-radius:8px;">
        ${
          callout.title
            ? `<div style="font-size:13px;font-weight:700;color:${palette.title};margin-bottom:4px;">${escapeHtml(
                callout.title
              )}</div>`
            : ""
        }
        <div style="font-size:13.5px;line-height:1.55;color:${palette.text};">${escapeHtml(callout.text)}</div>
      </div>`
    : "";

  const ctaHtml =
    ctaLabel && ctaUrl
      ? `<div style="margin:26px 0 8px 0;">
          <a href="${escapeHtml(
            ctaUrl
          )}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:${BRAND_PRIMARY};color:${BRAND_WHITE};font-size:14px;font-weight:600;text-decoration:none;padding:12px 24px;border-radius:8px;line-height:1.2;">${escapeHtml(
          ctaLabel
        )}</a>
        </div>
        <p style="margin:12px 0 0 0;font-size:12px;line-height:1.5;color:#64748B;word-break:break-all;">
          If the button does not work, copy and paste this link into your browser:<br />
          <a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer" style="color:${BRAND_PRIMARY};text-decoration:underline;">${escapeHtml(
          ctaUrl
        )}</a>
        </p>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${BG_SLATE};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;-webkit-font-smoothing:antialiased;">
  ${
    preheader
      ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>`
      : ""
  }
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${BG_SLATE};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:${BRAND_WHITE};border:1px solid ${BORDER_COLOR};border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,0.06);">
          <tr>
            <td style="background-color:${BRAND_PRIMARY};padding:24px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;color:${BRAND_WHITE};">Field Force</div>
                    ${
                      subtitle
                        ? `<div style="margin-top:3px;font-size:12.5px;color:rgba(255,255,255,0.85);">${escapeHtml(subtitle)}</div>`
                        : ""
                    }
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.28);color:${BRAND_WHITE};font-size:11px;font-weight:700;letter-spacing:0.06em;">${escapeHtml(
                      badge
                    )}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.3;font-weight:700;color:#0F172A;">${escapeHtml(
                title
              )}</h1>
              ${
                greeting
                  ? `<p style="margin:0 0 10px 0;font-size:14.5px;line-height:1.6;color:#0F172A;font-weight:500;">${escapeHtml(
                      greeting
                    )}</p>`
                  : ""
              }
              <p style="margin:0 0 16px 0;font-size:14.5px;line-height:1.6;color:#334155;">${escapeHtml(intro)}</p>
              ${rowsHtml}
              ${calloutHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:${BG_SLATE};border-top:1px solid ${BORDER_COLOR};">
              <p style="margin:0 0 4px 0;font-size:12px;line-height:1.5;color:#64748B;">
                This is an automated notification sent by <strong>${escapeHtml(sender.name)}</strong> (${escapeHtml(
    sender.email
  )}). Please do not reply directly to this email.
              </p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#94A3B8;">
                Portal: <a href="${escapeHtml(appUrl)}" target="_blank" rel="noopener noreferrer" style="color:${BRAND_PRIMARY};text-decoration:none;">${escapeHtml(
    appUrl
  )}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderPlainText({ title, greeting, intro, rows = [], callout = null, ctaLabel = "", ctaUrl = "" }) {
  const sender = getSender();
  const lines = ["FIELD FORCE", title, ""];
  if (greeting) lines.push(greeting, "");
  lines.push(intro, "");
  for (const row of rows) {
    lines.push(`${row.label}: ${row.value}`);
  }
  if (rows.length) lines.push("");
  if (callout) {
    if (callout.title) lines.push(`${callout.title}:`);
    lines.push(callout.text, "");
  }
  if (ctaLabel && ctaUrl) {
    lines.push(`${ctaLabel}: ${ctaUrl}`, "");
  }
  lines.push(`--`, `Automated email from ${sender.name} (${sender.email}). Do not reply.`);
  return lines.join("\n");
}

/**
 * Sends a transactional email via the Brevo REST API.
 * Fault-tolerant and non-throwing: logs errors/missing keys cleanly without breaking API requests.
 */
export async function sendEmail({ to, subject, html, text }) {
  try {
    const apiKey = (process.env.BREVO_API_KEY || "").trim();
    if (!apiKey) {
      console.warn(`[mailer] BREVO_API_KEY is not set; skipping email "${subject}"`);
      return { ok: false, skipped: true };
    }

    const recipients = normalizeRecipients(to);
    if (recipients.length === 0) {
      console.warn(`[mailer] No valid recipients for email "${subject}"`);
      return { ok: false, skipped: true };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(BREVO_ENDPOINT, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify({
          sender: getSender(),
          to: recipients,
          subject,
          ...(html ? { htmlContent: html } : {}),
          ...(text ? { textContent: text } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        console.error(`[mailer] Brevo API error (${response.status}) for "${subject}": ${body}`);
        return { ok: false, status: response.status, error: body };
      }

      const data = await response.json().catch(() => ({}));
      return { ok: true, messageId: data.messageId || null };
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    console.error(`[mailer] Failed to send email "${subject}":`, err?.message || err);
    return { ok: false, error: err?.message || "Unknown mailer error" };
  }
}

/**
 * Trigger 1: Notify all active Admin users when a user submits a forgot-password request.
 */
export async function sendForgotPasswordAdminEmail({ user, requestedAt = new Date() }) {
  try {
    const admins = await User.find({ role: "Admin", isActive: true }).select("name email").lean();
    if (!admins.length) return;

    const appUrl = getAppUrl();
    const ctaUrl = `${appUrl}/admin/users/${user._id}`;
    const timestamp = formatTimestamp(requestedAt);
    const rows = [
      { label: "Name", value: user.name },
      { label: "Email", value: user.email },
      { label: "Role", value: user.role },
      { label: "Employee Code", value: user.employeeCode || "N/A", mono: Boolean(user.employeeCode) },
      { label: "Requested At", value: timestamp },
    ];

    const title = "Password Reset Requested";
    const intro = `${user.name} has submitted a password reset request and needs an administrator to assign a new password.`;
    const subject = `Password Reset Request: ${user.name} (${user.role})`;
    const ctaLabel = "Open User Management";

    await Promise.allSettled(
      admins.map((admin) =>
        sendEmail({
          to: { email: admin.email, name: admin.name },
          subject,
          html: renderEmailLayout({
            preheader: `${user.name} requested a password reset.`,
            badge: "SECURITY",
            title,
            subtitle: "Administrator Action Required",
            greeting: `Hello ${admin.name},`,
            intro,
            rows,
            ctaLabel,
            ctaUrl,
          }),
          text: renderPlainText({
            title,
            greeting: `Hello ${admin.name},`,
            intro,
            rows,
            ctaLabel,
            ctaUrl,
          }),
        })
      )
    );
  } catch (err) {
    console.error("[mailer] sendForgotPasswordAdminEmail failed:", err?.message || err);
  }
}

/**
 * Trigger 2: Notify user when an Admin assigns/resets a new password.
 */
export async function sendAdminPasswordResetEmail({ user, newPassword }) {
  try {
    if (!user?.email || !newPassword) return;

    const appUrl = getAppUrl();
    const title = "Your Password Has Been Updated";
    const intro = "An administrator has reset your Field Force account password. Use the credentials below to sign in.";
    const rows = [
      { label: "Login Email", value: user.email },
      { label: "New Temporary Password", value: newPassword, mono: true },
    ];
    const callout = {
      tone: "warning",
      title: "Security Recommendation",
      text: "For your account security, please sign in using this temporary password and update it from your profile settings if needed.",
    };
    const ctaLabel = "Sign In to Field Force";

    await sendEmail({
      to: { email: user.email, name: user.name },
      subject: "Field Force — Your Password Has Been Reset",
      html: renderEmailLayout({
        preheader: "Your Field Force password was updated by an administrator.",
        badge: "SECURITY",
        title,
        subtitle: "Password Reset Confirmation",
        greeting: `Hello ${user.name},`,
        intro,
        rows,
        callout,
        ctaLabel,
        ctaUrl: appUrl,
      }),
      text: renderPlainText({
        title,
        greeting: `Hello ${user.name},`,
        intro,
        rows,
        callout,
        ctaLabel,
        ctaUrl: appUrl,
      }),
    });
  } catch (err) {
    console.error("[mailer] sendAdminPasswordResetEmail failed:", err?.message || err);
  }
}

/**
 * Trigger 3: Welcome email when an Admin creates a new user account.
 */
export async function sendWelcomeUserEmail({ user, password, manager = null }) {
  try {
    if (!user?.email) return;

    const appUrl = getAppUrl();
    let resolvedManager = manager;
    if (user.role === "MR" && user.manager && !resolvedManager) {
      resolvedManager = await User.findById(user.manager).select("name email").lean();
    }

    const managerDisplay =
      user.role === "MR"
        ? resolvedManager
          ? `${resolvedManager.name} (${resolvedManager.email})`
          : "Not assigned"
        : "N/A";

    const rows = [
      { label: "Full Name", value: user.name },
      { label: "Email", value: user.email },
      ...(password ? [{ label: "Temporary Password", value: password, mono: true }] : []),
      { label: "Role", value: user.role },
      { label: "Account Status", value: user.isActive !== false ? "Active" : "Inactive" },
      { label: "Assigned Territory", value: user.territory || "Not assigned" },
      { label: "Assigned Manager", value: managerDisplay },
    ];

    const title = "Welcome to Field Force";
    const intro = "Your Field Force account has been created by an administrator. Here are your account details:";
    const callout = password
      ? {
          tone: "info",
          title: "First Sign-In Tip",
          text: "Use your login email and temporary password above to sign in. You can change your password anytime from your account settings.",
        }
      : null;
    const ctaLabel = "Sign In to Field Force";

    await sendEmail({
      to: { email: user.email, name: user.name },
      subject: "Welcome to Field Force — Your Account Details",
      html: renderEmailLayout({
        preheader: `Welcome to Field Force, ${user.name}. Your ${user.role} account is ready.`,
        badge: "ACCOUNT CREATED",
        title,
        subtitle: "Account Onboarding",
        greeting: `Hello ${user.name},`,
        intro,
        rows,
        callout,
        ctaLabel,
        ctaUrl: appUrl,
      }),
      text: renderPlainText({
        title,
        greeting: `Hello ${user.name},`,
        intro,
        rows,
        callout,
        ctaLabel,
        ctaUrl: appUrl,
      }),
    });
  } catch (err) {
    console.error("[mailer] sendWelcomeUserEmail failed:", err?.message || err);
  }
}

/**
 * Trigger 4: Notify the assigned Manager when an MR submits a tour plan for approval.
 */
export async function sendTourPlanSubmittedEmail({ plan, mr, manager = null }) {
  try {
    const managerId = manager?._id || mr?.manager;
    const resolvedManager =
      manager?.email ? manager : managerId ? await User.findById(managerId).select("name email isActive").lean() : null;

    if (!resolvedManager?.email || resolvedManager.isActive === false) return;

    const appUrl = getAppUrl();
    const ctaUrl = `${appUrl}/manager/approvals/plans/${plan._id}`;
    const stopsCount = Array.isArray(plan.entries) ? plan.entries.length : 0;
    const monthLabel = formatMonth(plan.month);

    const rows = [
      { label: "Medical Representative", value: mr.name },
      { label: "Territory", value: mr.territory || "Not assigned" },
      { label: "Plan Month", value: monthLabel },
      { label: "Total Planned Stops", value: String(stopsCount) },
    ];

    const title = "Tour Plan Awaiting Approval";
    const intro = `${mr.name} has submitted a monthly tour plan for your review and approval.`;
    const ctaLabel = "Review & Approve Tour Plan";

    await sendEmail({
      to: { email: resolvedManager.email, name: resolvedManager.name },
      subject: `Tour Plan Approval Needed: ${mr.name} — ${monthLabel}`,
      html: renderEmailLayout({
        preheader: `${mr.name} submitted a tour plan for ${monthLabel} (${stopsCount} stops).`,
        badge: "APPROVAL NEEDED",
        title,
        subtitle: "Tour Plan Submission",
        greeting: `Hello ${resolvedManager.name},`,
        intro,
        rows,
        ctaLabel,
        ctaUrl,
      }),
      text: renderPlainText({
        title,
        greeting: `Hello ${resolvedManager.name},`,
        intro,
        rows,
        ctaLabel,
        ctaUrl,
      }),
    });
  } catch (err) {
    console.error("[mailer] sendTourPlanSubmittedEmail failed:", err?.message || err);
  }
}

/**
 * Trigger 5: Notify the MR when their Manager approves a tour plan.
 */
export async function sendTourPlanApprovedEmail({ plan, mr, manager }) {
  try {
    if (!mr?.email) return;

    const appUrl = getAppUrl();
    const ctaUrl = `${appUrl}/mr/plan/${plan._id}`;
    const stopsCount = Array.isArray(plan.entries) ? plan.entries.length : 0;
    const monthLabel = formatMonth(plan.month);

    const rows = [
      { label: "Plan Month", value: monthLabel },
      { label: "Approved By", value: manager?.name || "Manager" },
      { label: "Total Stops", value: String(stopsCount) },
    ];

    const remarks = String(plan.managerComment || "").trim();
    const callout = remarks
      ? {
          tone: "success",
          title: "Manager Remarks",
          text: remarks,
        }
      : null;

    const title = "Tour Plan Approved";
    const intro = "Great news — your monthly tour plan has been approved and is now active.";
    const ctaLabel = "View Active Tour Plan";

    await sendEmail({
      to: { email: mr.email, name: mr.name },
      subject: `Tour Plan Approved — ${monthLabel}`,
      html: renderEmailLayout({
        preheader: `Your ${monthLabel} tour plan was approved by ${manager?.name || "your manager"}.`,
        badge: "APPROVED",
        title,
        subtitle: "Tour Plan Confirmation",
        greeting: `Hello ${mr.name},`,
        intro,
        rows,
        callout,
        ctaLabel,
        ctaUrl,
      }),
      text: renderPlainText({
        title,
        greeting: `Hello ${mr.name},`,
        intro,
        rows,
        callout,
        ctaLabel,
        ctaUrl,
      }),
    });
  } catch (err) {
    console.error("[mailer] sendTourPlanApprovedEmail failed:", err?.message || err);
  }
}

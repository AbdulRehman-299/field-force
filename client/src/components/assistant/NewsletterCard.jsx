import React, { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Newspaper, Copy, Check, Download, Printer, ChevronDown, ChevronUp } from "lucide-react";
import Markdown, { renderMarkdown } from "../../utils/markdown.jsx";

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function buildHtml({ title, monthLabel, scopeLabel, markdown }) {
  const body = renderToStaticMarkup(<div>{renderMarkdown(markdown)}</div>);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>
body{margin:0;background:#f4f8f6;color:#12332a;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{background:#087f5b;color:#fff;padding:28px 20px;text-align:center}
header small{display:block;opacity:.85;letter-spacing:.08em;text-transform:uppercase;font-size:12px;margin-bottom:6px}
header h1{margin:0;font-size:26px;line-height:1.25}
main{max-width:720px;margin:24px auto;background:#fff;border:1px solid #d6e6df;border-radius:12px;padding:8px 28px 24px}
h3,h4,h5,h6{color:#087f5b;margin:24px 0 8px}
table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #e3eee9;padding:6px 10px;text-align:left}th{background:#eef7f3}
blockquote{margin:12px 0;padding:6px 14px;border-left:4px solid #42b99a;background:#f1faf6}
footer{text-align:center;color:#6b8a80;font-size:12px;margin:0 0 28px}
@media print{body{background:#fff}main{border:0;margin:0;max-width:none}}
</style></head><body>
<header><small>FieldForce &bull; ${escapeHtml(monthLabel || "")}</small><h1>${escapeHtml(title)}</h1></header>
<main>${body}</main><footer>${escapeHtml(scopeLabel || "")}</footer></body></html>`;
}

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function printHtml(html) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.onload = () => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 2000);
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}

export default function NewsletterCard({ payload }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const title = payload?.title || "Monthly newsletter";
  const slug = `newsletter_${payload?.month || "latest"}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(payload.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked: the download buttons still work
    }
  }

  return (
    <div className="ai-card">
      <div className="ai-card-head">
        <span className="ai-card-ico"><Newspaper aria-hidden="true" /></span>
        <div>
          <strong>{title}</strong>
          <span>{[payload?.monthLabel, payload?.scopeLabel].filter(Boolean).join(" • ")}</span>
        </div>
      </div>

      <div className={`ai-paper ${expanded ? "open" : ""}`}>
        <Markdown text={payload?.markdown || ""} />
      </div>
      <button type="button" className="btn btn-neutral btn-sm ai-paper-toggle" onClick={() => setExpanded((e) => !e)}>
        {expanded ? <ChevronUp /> : <ChevronDown />} {expanded ? "Show less" : "Read full newsletter"}
      </button>

      <div className="ai-card-foot">
        <button type="button" className="btn btn-neutral btn-sm" onClick={copy}>
          {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy text"}
        </button>
        <span className="ai-card-actions">
          <button type="button" className="btn btn-neutral btn-sm" onClick={() => printHtml(buildHtml(payload))}>
            <Printer /> Print / PDF
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => download(`${slug}.html`, buildHtml(payload), "text/html;charset=utf-8")}>
            <Download /> Download
          </button>
        </span>
      </div>
    </div>
  );
}

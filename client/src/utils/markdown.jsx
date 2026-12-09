import React from "react";

// Small, dependency-free markdown renderer. It builds React elements (never raw HTML), so model output cannot inject markup.

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))|(\*[^*\s][^*\n]*\*)|(_[^_\s][^_\n]*_)/g;

function renderInline(text, keyPrefix = "i") {
  const out = [];
  let last = 0;
  let n = 0;
  for (const match of text.matchAll(INLINE)) {
    const [token] = match;
    if (match.index > last) out.push(text.slice(last, match.index));
    const key = `${keyPrefix}-${n++}`;
    if (token.startsWith("`")) {
      out.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      out.push(<strong key={key}>{renderInline(token.slice(2, -2), key)}</strong>);
    } else if (token.startsWith("[")) {
      const close = token.indexOf("](");
      out.push(
        <a key={key} href={token.slice(close + 2, -1)} target="_blank" rel="noopener noreferrer">
          {renderInline(token.slice(1, close), key)}
        </a>
      );
    } else {
      out.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const isTableRow = (l) => /^\s*\|.*\|\s*$/.test(l);
const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const splitRow = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function renderMarkdown(source) {
  const lines = String(source || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    if (line.trim().startsWith("```")) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      i++;
      blocks.push(<pre key={key++}><code>{code.join("\n")}</code></pre>);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const Tag = `h${Math.min(heading[1].length + 2, 6)}`;
      blocks.push(<Tag key={key++}>{renderInline(heading[2], `h${key}`)}</Tag>);
      i++;
      continue;
    }

    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<hr key={key++} />);
      i++;
      continue;
    }

    if (isTableRow(line) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = splitRow(line);
      const rows = [];
      i += 2;
      while (i < lines.length && isTableRow(lines[i])) rows.push(splitRow(lines[i++]));
      const k = key++;
      blocks.push(
        <div className="md-table" key={k}>
          <table>
            <thead><tr>{head.map((c, c2) => <th key={c2}>{renderInline(c, `th${k}-${c2}`)}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, r2) => (
                <tr key={r2}>{r.map((c, c2) => <td key={c2}>{renderInline(c, `td${k}-${r2}-${c2}`)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    const bullet = /^\s*[-*+]\s+/;
    const numbered = /^\s*\d+[.)]\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const re = ordered ? numbered : bullet;
      const items = [];
      while (i < lines.length && re.test(lines[i])) items.push(lines[i++].replace(re, ""));
      const k = key++;
      const List = ordered ? "ol" : "ul";
      blocks.push(<List key={k}>{items.map((t, n) => <li key={n}>{renderInline(t, `li${k}-${n}`)}</li>)}</List>);
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ""));
      blocks.push(<blockquote key={key++}>{renderInline(quote.join(" "), `q${key}`)}</blockquote>);
      continue;
    }

    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(\s*([-*+]|\d+[.)])\s+|#{1,4}\s|\s*>|\s*```)/.test(lines[i]) && !isTableRow(lines[i])) {
      para.push(lines[i++]);
    }
    if (!para.length) para.push(lines[i++]);
    const k = key++;
    blocks.push(
      <p key={k}>
        {para.map((t, n) => (
          <React.Fragment key={n}>
            {n > 0 && <br />}
            {renderInline(t, `p${k}-${n}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }
  return blocks;
}

export default function Markdown({ text }) {
  return <div className="md">{renderMarkdown(text)}</div>;
}

/**
 * A small markdown renderer for Saarthi's replies.
 *
 * Why not a library: iaes-fairs has no markdown dependency, and adding one to a
 * production app that takes payments is a bigger decision than one chat page
 * warrants. Why not dangerouslySetInnerHTML: this renders text a language model
 * wrote, which may itself contain text a web page fed it. Emitting React
 * elements makes injection impossible rather than merely unlikely - there is no
 * HTML parse step for anything to escape from.
 *
 * It covers what the agent's instruction actually asks for: headings, bullet
 * and numbered lists, bold, italic, inline code and links. Anything else is
 * shown as the plain text it is, which is a safe way to be wrong.
 */

import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Only these schemes become links. A markdown link is the one place a model's
 * output turns into something clickable, so `javascript:` and `data:` are
 * rendered as text instead.
 */
const SAFE_SCHEMES = ["http://", "https://", "mailto:", "tel:", "/"];

function isSafeHref(href: string): boolean {
  const value = href.trim().toLowerCase();
  return SAFE_SCHEMES.some((scheme) => value.startsWith(scheme));
}

/** Inline markup, innermost-last so nested spans still resolve. */
const INLINE = /(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|_[^_]+_)/;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let index = 0;

  while (rest.length) {
    const match = INLINE.exec(rest);
    if (!match || match.index === undefined) {
      out.push(rest);
      break;
    }

    if (match.index > 0) out.push(rest.slice(0, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;

    if (token.startsWith("[")) {
      const close = token.indexOf("](");
      const label = token.slice(1, close);
      const href = token.slice(close + 2, -1);
      if (isSafeHref(href)) {
        out.push(
          <Link
            key={key}
            href={href}
            target={href.startsWith("/") ? undefined : "_blank"}
            rel={href.startsWith("/") ? undefined : "noopener noreferrer"}
            className="font-medium text-navy underline decoration-gold/60 underline-offset-2 hover:decoration-gold"
          >
            {label}
          </Link>,
        );
      } else {
        // Not a scheme we will click. Show the words, drop the target.
        out.push(<span key={key}>{label}</span>);
      }
    } else if (token.startsWith("**")) {
      out.push(
        <strong key={key} className="font-semibold text-navy">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`")) {
      out.push(
        <code
          key={key}
          className="rounded bg-navy/[0.06] px-1 py-0.5 font-mono text-[0.9em] text-navy"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      out.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }

    rest = rest.slice(match.index + token.length);
  }

  return out;
}

type Block =
  | { kind: "heading"; level: 2 | 3 | 4; text: string }
  | { kind: "bullets"; items: string[] }
  | { kind: "numbers"; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "paragraph"; text: string };

function parse(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ kind: "paragraph", text: paragraph.join(" ").trim() });
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flush();
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flush();
      // Everything lands at h3 or smaller: the page's own h1 and h2 own the
      // document outline, and a reply must not outrank them.
      const level = Math.min(4, Math.max(3, heading[1].length + 1)) as 3 | 4;
      blocks.push({ kind: "heading", level, text: heading[2] });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      i -= 1;
      blocks.push({ kind: "bullets", items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
        i += 1;
      }
      i -= 1;
      blocks.push({ kind: "numbers", items });
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      flush();
      blocks.push({ kind: "quote", text: trimmed.replace(/^>\s?/, "") });
      continue;
    }

    paragraph.push(trimmed);
  }

  flush();
  return blocks;
}

export function Markdown({ text }: { text: string }) {
  const blocks = parse(text);

  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-navy/90">
      {blocks.map((block, index) => {
        const key = `b${index}`;
        if (block.kind === "heading") {
          const Tag = (`h${block.level}` as unknown) as "h3";
          return (
            <Tag
              key={key}
              className="pt-1 font-serif text-base font-semibold text-navy"
            >
              {renderInline(block.text, key)}
            </Tag>
          );
        }
        if (block.kind === "bullets") {
          return (
            <ul key={key} className="list-disc space-y-1.5 pl-5 marker:text-gold">
              {block.items.map((item, j) => (
                <li key={`${key}-${j}`}>{renderInline(item, `${key}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.kind === "numbers") {
          return (
            <ol
              key={key}
              className="list-decimal space-y-1.5 pl-5 marker:font-medium marker:text-navy/60"
            >
              {block.items.map((item, j) => (
                <li key={`${key}-${j}`}>{renderInline(item, `${key}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        if (block.kind === "quote") {
          return (
            <blockquote
              key={key}
              className="border-l-2 border-gold/50 pl-3 text-navy/75"
            >
              {renderInline(block.text, key)}
            </blockquote>
          );
        }
        return <p key={key}>{renderInline(block.text, key)}</p>;
      })}
    </div>
  );
}

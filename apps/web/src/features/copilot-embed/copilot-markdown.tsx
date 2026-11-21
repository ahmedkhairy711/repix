import { Fragment, type ReactElement, type ReactNode } from 'react';

interface InlineToken {
  type: 'text' | 'bold' | 'italic' | 'code' | 'bidi' | 'link';
  value: string;
  href?: string;
}

const INLINE_PATTERN =
  /(\[[^\]\n]+\]\(\/[^)\s]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\+?\d[\d\s-]{6,}\d|\([A-Za-z0-9_./ -]{2,30}\))/g;

function isSafeRelativeLink(href: string): boolean {
  return href.startsWith('/') && !href.startsWith('//') && !href.includes('\\');
}

function tokenizeInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, index) });
    }
    const raw = match[0];
    if (raw.startsWith('[') && raw.endsWith(')')) {
      const linkMatch = /^\[([^\]\n]+)\]\((\/[^)\s]+)\)$/.exec(raw);
      if (linkMatch?.[1] && linkMatch[2] && isSafeRelativeLink(linkMatch[2])) {
        tokens.push({ type: 'link', value: linkMatch[1], href: linkMatch[2] });
      } else {
        tokens.push({ type: 'text', value: raw });
      }
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'bidi', value: raw });
    }
    lastIndex = index + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
}

function renderInline(
  text: string,
  keyPrefix: string,
  onNavigate?: (path: string) => void,
): ReactNode[] {
  return tokenizeInline(text).map((token, idx) => {
    const key = `${keyPrefix}-${String(idx)}`;
    switch (token.type) {
      case 'link': {
        const targetPath = token.href ?? '/';
        return (
          <button
            key={key}
            type="button"
            onClick={() => onNavigate?.(targetPath)}
            className="inline font-medium text-primary underline decoration-primary/40 underline-offset-2 transition-colors hover:decoration-primary"
          >
            {token.value}
          </button>
        );
      }
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-foreground">
            {renderInline(token.value, `${key}-b`, onNavigate)}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic">
            {token.value}
          </em>
        );
      case 'code':
        return (
          <code
            key={key}
            dir="ltr"
            className="mx-0.5 inline-block rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] font-medium text-primary"
          >
            {token.value}
          </code>
        );
      case 'bidi':
        return (
          <bdi key={key} dir="ltr" className="inline-block">
            {token.value}
          </bdi>
        );
      case 'text':
      default:
        return <Fragment key={key}>{token.value}</Fragment>;
    }
  });
}

type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'paragraph'; lines: string[] };

const BULLET_REGEX = /^\s*(?:[-*•])\s+(.*)$/;
const ORDERED_REGEX = /^\s*\d+[.)]\s+(.*)$/;
const HEADING_REGEX = /^(#{1,3})\s+(.*)$/;
const TABLE_SEP_REGEX = /^\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/;

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function stripMarkdownForCsv(cell: string): string {
  return cell
    .replaceAll(/\*\*([^*]+)\*\*/g, '$1')
    .replaceAll(/`([^`]+)`/g, '$1')
    .replaceAll(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function escapeCsvCell(raw: string): string {
  const clean = stripMarkdownForCsv(raw);
  if (clean.includes(',') || clean.includes('"') || clean.includes('\n')) {
    return `"${clean.replaceAll('"', '""')}"`;
  }
  return clean;
}

export function buildCsvFromTable(headers: string[], rows: string[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM ensures Arabic text opens cleanly in Microsoft Excel
  return `\uFEFF${lines.join('\r\n')}`;
}

function downloadTableCsv(headers: string[], rows: string[][]): void {
  if (typeof window === 'undefined' || typeof Blob === 'undefined') {
    return;
  }
  const csv = buildCsvFromTable(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `repix-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function parseBlocks(markdown: string): Block[] {
  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const nextLine = rawLines[i + 1] ?? '';
    if (trimmed.includes('|') && TABLE_SEP_REGEX.test(nextLine.trim())) {
      const headers = splitTableCells(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < rawLines.length) {
        const rowLine = (rawLines[i] ?? '').trim();
        if (!rowLine || !rowLine.includes('|')) {
          break;
        }
        rows.push(splitTableCells(rowLine));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    const headingMatch = HEADING_REGEX.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: (headingMatch[1] ?? '#').length,
        text: (headingMatch[2] ?? '').trim(),
      });
      i += 1;
      continue;
    }

    if (BULLET_REGEX.test(line)) {
      const items: string[] = [];
      while (i < rawLines.length) {
        const m = BULLET_REGEX.exec(rawLines[i] ?? '');
        if (!m) {
          break;
        }
        items.push((m[1] ?? '').trim());
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (ORDERED_REGEX.test(line)) {
      const items: string[] = [];
      while (i < rawLines.length) {
        const m = ORDERED_REGEX.exec(rawLines[i] ?? '');
        if (!m) {
          break;
        }
        items.push((m[1] ?? '').trim());
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (i < rawLines.length) {
      const cur = rawLines[i] ?? '';
      const curTrimmed = cur.trim();
      if (
        !curTrimmed ||
        HEADING_REGEX.test(curTrimmed) ||
        BULLET_REGEX.test(cur) ||
        ORDERED_REGEX.test(cur)
      ) {
        break;
      }
      const peek = rawLines[i + 1] ?? '';
      if (curTrimmed.includes('|') && TABLE_SEP_REGEX.test(peek.trim())) {
        break;
      }
      paragraphLines.push(curTrimmed);
      i += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraphLines });
    }
  }

  return blocks;
}

export interface CopilotMarkdownProps {
  content: string;
  locale?: 'ar' | 'en';
  onNavigate?: (path: string) => void;
}

/**
 * Zero-dependency, XSS-safe Markdown renderer tailored for Arabic/English RTL Copilot replies.
 * Supports bold, italic, code, lists, tables (with 1-click UTF-8 CSV export), safe internal links,
 * and BiDi isolation (`<bdi>`) so RTL punctuation never inverts.
 */
export function CopilotMarkdown({
  content,
  locale = 'ar',
  onNavigate,
}: CopilotMarkdownProps): ReactElement {
  const blocks = parseBlocks(content);
  const csvLabel = locale === 'ar' ? 'تصدير CSV' : 'Export CSV';

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-foreground">
      {blocks.map((block, idx) => {
        const blockKey = `blk-${String(idx)}`;
        switch (block.type) {
          case 'heading': {
            const sizeClass =
              block.level === 1
                ? 'text-sm font-bold'
                : block.level === 2
                  ? 'text-[13.5px] font-semibold'
                  : 'text-xs font-semibold text-muted-foreground';
            return (
              <p key={blockKey} className={sizeClass}>
                {renderInline(block.text, blockKey, onNavigate)}
              </p>
            );
          }
          case 'ul':
            return (
              <ul key={blockKey} className="space-y-1.5 ps-1">
                {block.items.map((item, itemIdx) => (
                  <li key={`${blockKey}-li-${String(itemIdx)}`} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/70"
                    />
                    <span className="min-w-0 flex-1">
                      {renderInline(item, `${blockKey}-li-${String(itemIdx)}`, onNavigate)}
                    </span>
                  </li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={blockKey} className="space-y-1.5 ps-0.5">
                {block.items.map((item, itemIdx) => (
                  <li key={`${blockKey}-ol-${String(itemIdx)}`} className="flex items-start gap-2">
                    <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                      {itemIdx + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      {renderInline(item, `${blockKey}-ol-${String(itemIdx)}`, onNavigate)}
                    </span>
                  </li>
                ))}
              </ol>
            );
          case 'table':
            return (
              <div
                key={blockKey}
                className="overflow-hidden rounded-lg border border-border bg-background/60"
              >
                <div className="flex items-center justify-end border-b border-border/70 bg-muted/40 px-2 py-1">
                  <button
                    type="button"
                    onClick={() => downloadTableCsv(block.headers, block.rows)}
                    className="rounded px-2 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10"
                  >
                    {csvLabel}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/60">
                        {block.headers.map((header, hIdx) => (
                          <th
                            key={`${blockKey}-th-${String(hIdx)}`}
                            className="px-2.5 py-1.5 text-start font-semibold text-foreground"
                          >
                            {renderInline(header, `${blockKey}-th-${String(hIdx)}`, onNavigate)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, rIdx) => (
                        <tr
                          key={`${blockKey}-tr-${String(rIdx)}`}
                          className="border-b border-border/60 last:border-b-0"
                        >
                          {row.map((cell, cIdx) => (
                            <td
                              key={`${blockKey}-td-${String(rIdx)}-${String(cIdx)}`}
                              className="px-2.5 py-1.5 text-foreground"
                            >
                              {renderInline(
                                cell,
                                `${blockKey}-td-${String(rIdx)}-${String(cIdx)}`,
                                onNavigate,
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          case 'paragraph':
          default:
            return (
              <p key={blockKey} className="break-words">
                {block.lines.map((line, lIdx) => (
                  <Fragment key={`${blockKey}-ln-${String(lIdx)}`}>
                    {lIdx > 0 ? <br /> : null}
                    {renderInline(line, `${blockKey}-ln-${String(lIdx)}`, onNavigate)}
                  </Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}

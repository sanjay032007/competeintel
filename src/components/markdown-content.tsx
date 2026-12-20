"use client"

import React from "react"

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === "https:" || u.protocol === "http:"
  } catch {
    return false
  }
}

export function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g)
  return tokens.map((part, i) => {
    if (!part) return null
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-muted/70 border border-border/60 font-mono text-[12px] text-foreground break-words"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {renderInlineMarkdown(part.slice(2, -2))}
        </strong>
      )
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={i} className="italic text-foreground/90">
          {renderInlineMarkdown(part.slice(1, -1))}
        </em>
      )
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (linkMatch) {
      const [, label, href] = linkMatch
      if (isSafeHttpUrl(href.trim())) {
        return (
          <a
            key={i}
            href={href.trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#D95D39] underline underline-offset-2 hover:text-[#C24E2C] break-words"
          >
            {label}
          </a>
        )
      }
      return <span key={i}>{label}</span>
    }
    return <React.Fragment key={i}>{part}</React.Fragment>
  })
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim())
}

function isTableSeparator(line: string): boolean {
  const cells = parseTableRow(line)
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c))
}

export function FormattedMessageContent({ content }: { content: string }) {
  const lines = content.split("\n")
  const blocks: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const raw = lines[i]
    const trimmed = raw.trim()

    if (!trimmed) {
      blocks.push(<div key={`sp-${i}`} className="h-1.5" />)
      i++
      continue
    }

    // Markdown table detection: header line with | followed by separator line
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      lines[i + 1].trim().includes("|") &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(parseTableRow(lines[i]))
        i++
      }
      blocks.push(
        <div key={`tbl-${i}`} className="overflow-x-auto my-2 rounded-xl border border-border/80 bg-card/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-muted/40 border-b border-border/80">
                {headers.map((h, hi) => (
                  <th key={hi} className="py-2 px-3 font-semibold text-foreground whitespace-nowrap">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-muted/20">
                  {headers.map((_, ci) => (
                    <td key={ci} className="py-2 px-3 text-foreground/90 align-top">
                      {renderInlineMarkdown(row[ci] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    // Headings
    if (trimmed.startsWith("#### ")) {
      blocks.push(
        <h5 key={`h5-${i}`} className="font-semibold text-xs uppercase tracking-wider text-muted-foreground pt-2">
          {renderInlineMarkdown(trimmed.replace(/^####\s+/, ""))}
        </h5>
      )
      i++
      continue
    }
    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h4 key={`h4-${i}`} className="font-semibold text-sm text-foreground pt-2 border-b border-border/60 pb-1">
          {renderInlineMarkdown(trimmed.replace(/^###\s+/, ""))}
        </h4>
      )
      i++
      continue
    }
    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h3 key={`h3-${i}`} className="font-serif-header font-normal text-base text-foreground pt-2 border-b border-border/70 pb-1.5">
          {renderInlineMarkdown(trimmed.replace(/^##\s+/, ""))}
        </h3>
      )
      i++
      continue
    }

    // Bullet points
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      blocks.push(
        <div key={`ul-${i}`} className="flex items-start gap-2 pl-1">
          <span className="text-[#D95D39] select-none leading-relaxed">•</span>
          <span className="flex-1">{renderInlineMarkdown(trimmed.replace(/^[-*]\s+/, ""))}</span>
        </div>
      )
      i++
      continue
    }

    // Numbered list
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/)
    if (numMatch) {
      blocks.push(
        <div key={`ol-${i}`} className="flex items-start gap-2 pl-1">
          <span className="font-medium text-muted-foreground text-xs min-w-[16px] shrink-0 mt-0.5">
            {numMatch[1]}.
          </span>
          <span className="flex-1">{renderInlineMarkdown(numMatch[2])}</span>
        </div>
      )
      i++
      continue
    }

    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed">
        {renderInlineMarkdown(raw)}
      </p>
    )
    i++
  }

  return <div className="space-y-2 text-foreground text-sm leading-relaxed">{blocks}</div>
}

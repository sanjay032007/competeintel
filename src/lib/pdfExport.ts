import { AuditReport } from "./mockData"

function escapePdfText(text: string): string {
  // Replace non-ASCII chars with safe equivalents for WinAnsiEncoding PDF Helvetica font
  const ascii = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "*")
    .replace(/[^\x20-\x7E]/g, " ")
  return ascii.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ")
  const lines: string[] = []
  let current = ""
  for (const w of words) {
    if (!current) {
      current = w
    } else if (current.length + 1 + w.length <= maxChars) {
      current += " " + w
    } else {
      lines.push(current)
      current = w
    }
  }
  if (current) lines.push(current)
  return lines.length > 0 ? lines : [""]
}

interface PdfLine {
  text: string
  size: number
  bold?: boolean
  color?: [number, number, number]
  spaceAfter?: number
}

/**
 * Generates a clean multi-page PDF 1.4 binary Blob for an AuditReport with zero external dependencies.
 */
export function generateAuditPdfBlob(report: AuditReport): Blob {
  const entries: PdfLine[] = []
  const dark: [number, number, number] = [0.08, 0.07, 0.06]
  const muted: [number, number, number] = [0.42, 0.39, 0.36]
  const accent: [number, number, number] = [0.85, 0.36, 0.22]

  entries.push({ text: "COMPETEINTEL AUDIT REPORT", size: 9, bold: true, color: accent, spaceAfter: 6 })
  entries.push({ text: report.businessName, size: 20, bold: true, color: dark, spaceAfter: 6 })

  const meta = [
    report.website || "",
    `${report.competitors.length} entities`,
    `${report.scale || "startup"} scale`,
    new Date(report.createdAt).toLocaleDateString(),
  ]
    .filter(Boolean)
    .join("  |  ")
  entries.push({ text: meta, size: 9, color: muted, spaceAfter: 12 })

  if (report.description) {
    entries.push({ text: "Target Profile", size: 11, bold: true, color: dark, spaceAfter: 4 })
    for (const line of wrapLines(report.description, 88)) {
      entries.push({ text: line, size: 10, color: dark, spaceAfter: 3 })
    }
    entries.push({ text: "", size: 8, spaceAfter: 8 })
  }

  for (const comp of report.competitors) {
    const header = `${comp.name}${comp.isSelf ? " (Target)" : ""}${comp.domain ? ` - ${comp.domain}` : ""}`
    entries.push({ text: header, size: 13, bold: true, color: comp.isSelf ? accent : dark, spaceAfter: 5 })

    if (comp.insufficientData) {
      entries.push({ text: "Status: Website unreachable or protected.", size: 10, color: muted, spaceAfter: 10 })
      continue
    }

    const fields: Array<[string, string]> = [
      ["Summary", comp.productSummary || ""],
      ["Pricing", comp.pricing || "Not publicly listed"],
      ["Positioning", comp.positioning || "Not publicly listed"],
    ]

    for (const [label, val] of fields) {
      if (!val) continue
      const wrapped = wrapLines(`${label}: ${val}`, 86)
      for (const l of wrapped) {
        entries.push({ text: l, size: 10, color: dark, spaceAfter: 3 })
      }
    }

    const feats = comp.keyFeatures || comp.whatTheyOffer || []
    if (feats.length > 0) {
      entries.push({ text: "Key Features:", size: 10, bold: true, color: dark, spaceAfter: 3 })
      for (const feat of feats.slice(0, 8)) {
        for (const l of wrapLines(`* ${feat}`, 84)) {
          entries.push({ text: `  ${l}`, size: 9.5, color: dark, spaceAfter: 2.5 })
        }
      }
    }

    entries.push({ text: "", size: 8, spaceAfter: 10 })
  }

  // Paginate lines across Letter pages (612 x 792 pt)
  const pageWidth = 612
  const pageHeight = 792
  const marginX = 50
  const startY = 742
  const bottomY = 54

  const pages: string[] = []
  let cmds: string[] = []
  let y = startY

  const flushPage = () => {
    pages.push(cmds.join("\n"))
    cmds = []
    y = startY
  }

  for (const item of entries) {
    const step = item.size + (item.spaceAfter ?? 4)
    if (y - step < bottomY) {
      flushPage()
    }
    if (item.text) {
      const [r, g, b] = item.color ?? dark
      const fontKey = item.bold ? "/F2" : "/F1"
      cmds.push(
        `BT ${fontKey} ${item.size} Tf ${r.toFixed(2)} ${g.toFixed(2)} ${b.toFixed(2)} rg ${marginX} ${y.toFixed(1)} Td (${escapePdfText(item.text)}) Tj ET`
      )
    }
    y -= step
  }
  if (cmds.length > 0 || pages.length === 0) {
    flushPage()
  }

  // Build PDF object table
  const objects: string[] = []
  const addObj = (body: string) => {
    objects.push(body)
    return objects.length
  }

  const f1Id = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
  const f2Id = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

  const pageIds: number[] = []
  const pagesPlaceholderId = addObj("") // replaced below

  for (const contentStream of pages) {
    const streamLen = new TextEncoder().encode(contentStream).length
    const contentId = addObj(`<< /Length ${streamLen} >>\nstream\n${contentStream}\nendstream`)
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesPlaceholderId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >> >> /Contents ${contentId} 0 R >>`
    )
    pageIds.push(pageId)
  }

  objects[pagesPlaceholderId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesPlaceholderId} 0 R >>`)

  let pdf = "%PDF-1.4\n"
  const offsets: number[] = [0]
  for (let i = 0; i < objects.length; i++) {
    offsets.push(new TextEncoder().encode(pdf).length)
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }

  const xrefOffset = new TextEncoder().encode(pdf).length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`

  return new Blob([pdf], { type: "application/pdf" })
}

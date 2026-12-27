from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

NAVY = RGBColor(0x0C, 0x1B, 0x2E)
AEGEAN = RGBColor(0x1B, 0x56, 0x88)
SLATE = RGBColor(0x4C, 0x60, 0x75)
DARK_TEXT = RGBColor(0x1F, 0x29, 0x37)


def set_cell_shading(cell, fill_hex):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_cell_margins(cell, top=100, bottom=100, left=140, right=140):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for m, val in [("top", top), ("bottom", bottom), ("left", left), ("right", right)]:
        node = OxmlElement(f"w:{m}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def add_bottom_border(paragraph, color_hex="D8E2EC", sz="6"):
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'  <w:bottom w:val="single" w:sz="{sz}" w:space="6" w:color="{color_hex}"/>'
        f'</w:pBdr>'
    )
    pPr.append(pBdr)


def add_heading_styled(doc, text, size=14, color=NAVY, space_before=16, space_after=6, rule=True):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    run = p.add_run(text)
    run.font.name = "Calibri"
    run.font.size = Pt(size)
    run.font.bold = True
    run.font.color.rgb = color
    if rule:
        add_bottom_border(p, "1B5688", "8")
    return p


def add_body(doc, text, space_after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.22
    run = p.add_run(text)
    run.font.name = "Calibri"
    run.font.size = Pt(10.5)
    run.font.color.rgb = DARK_TEXT
    return p


def add_bullet(doc, lead, text):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.2
    r1 = p.add_run(lead)
    r1.font.name = "Calibri"
    r1.font.size = Pt(10.5)
    r1.font.bold = True
    r1.font.color.rgb = NAVY
    r2 = p.add_run(text)
    r2.font.name = "Calibri"
    r2.font.size = Pt(10.5)
    r2.font.color.rgb = DARK_TEXT
    return p


doc = Document()

# Page margins
for section in doc.sections:
    section.top_margin = Inches(0.75)
    section.bottom_margin = Inches(0.7)
    section.left_margin = Inches(0.8)
    section.right_margin = Inches(0.8)

# === COVER HEADER BANNER ===
banner = doc.add_table(rows=1, cols=1)
banner.alignment = WD_TABLE_ALIGNMENT.CENTER
banner_cell = banner.cell(0, 0)
set_cell_shading(banner_cell, "0C1B2E")
set_cell_margins(banner_cell, top=220, bottom=220, left=260, right=260)

bp = banner_cell.paragraphs[0]
bp.paragraph_format.space_after = Pt(4)
kicker = bp.add_run("INTERACTUP NEXUS NATIONAL HACKATHON  ·  PROJECT SUBMISSION")
kicker.font.name = "Calibri"
kicker.font.size = Pt(8.5)
kicker.font.bold = True
kicker.font.color.rgb = RGBColor(0x9C, 0xCA, 0xEF)

tp = banner_cell.add_paragraph()
tp.paragraph_format.space_after = Pt(4)
title = tp.add_run("InteractUp — Website Redesign")
title.font.name = "Georgia"
title.font.size = Pt(24)
title.font.bold = True
title.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

sp = banner_cell.add_paragraph()
sp.paragraph_format.space_after = Pt(0)
sub = sp.add_run("Where Students Connect, Create & Lead  |  Editorial Interactive Web Experience")
sub.font.name = "Calibri"
sub.font.size = Pt(10.5)
sub.font.color.rgb = RGBColor(0xDE, 0xEC, 0xF7)

# === 1. REQUIRED PUBLIC LINKS ===
add_heading_styled(doc, "1. Submission Links (Ensure Public Access)")

note = doc.add_paragraph()
note.paragraph_format.space_after = Pt(6)
nr = note.add_run(
    "Replace each bracketed placeholder below with your publicly accessible link before submitting. "
    "Test every link in an incognito/private browser window to verify public access."
)
nr.font.name = "Calibri"
nr.font.size = Pt(9.5)
nr.font.italic = True
nr.font.color.rgb = SLATE

links_table = doc.add_table(rows=5, cols=2)
links_table.alignment = WD_TABLE_ALIGNMENT.CENTER
links_table.autofit = False

col_widths = [Inches(2.35), Inches(4.55)]
rows_data = [
    ("Deliverable", "Public URL"),
    ("Live Website Link", "https://research-one-peach.vercel.app/interactup"),
    ("Source Code Repository Link", "https://github.com/sanjay032007/competeintel"),
    ("Walkthrough Demo Video Link", "https://research-one-peach.vercel.app/interactup/demo/interactup-nexus-demo.webm"),
    ("Google Drive Folder Link", "[UPLOAD local demo + .docx to Google Drive & paste public link here]"),
]

for r_idx, (col1, col2) in enumerate(rows_data):
    row = links_table.rows[r_idx]
    for c_idx, text in enumerate((col1, col2)):
        cell = row.cells[c_idx]
        cell.width = col_widths[c_idx]
        set_cell_margins(cell, top=110, bottom=110, left=140, right=140)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        run = p.add_run(text)
        run.font.name = "Calibri"
        if r_idx == 0:
            set_cell_shading(cell, "EDF3F9")
            run.font.size = Pt(9.5)
            run.font.bold = True
            run.font.color.rgb = NAVY
        else:
            if r_idx % 2 == 0:
                set_cell_shading(cell, "F8FAFC")
            run.font.size = Pt(10)
            run.font.bold = (c_idx == 0)
            run.font.color.rgb = NAVY if c_idx == 0 else AEGEAN

# === 2. PROJECT EXPLANATION ===
add_heading_styled(doc, "2. Project Explanation")

add_body(
    doc,
    "This submission is a complete visual and interactive redesign of the InteractUp website "
    "(interactup.in), built to clearly communicate InteractUp's identity as a free global public "
    "speaking, debate, leadership, and youth professional development community."
)

add_body(
    doc,
    "Rather than using a generic SaaS dashboard or card-heavy template, the website adopts an "
    "editorial, spacious aesthetic built around light sky-blue, crisp white, and deep navy ink — "
    "pairing high-contrast serif display headings (Cormorant Garamond) with clean geometric "
    "sans-serif body text (Plus Jakarta Sans). All organizational descriptions, programs, and "
    "opportunity categories are grounded strictly in publicly verified InteractUp information, "
    "with no fabricated statistics, invented partner colleges, or fake testimonials."
)

add_heading_styled(doc, "Key Features & Sections", size=11.5, color=AEGEAN, space_before=10, space_after=4, rule=False)

add_bullet(
    doc,
    "Editorial Hero & Subtle Connection Particles: ",
    "Full-viewport hero featuring diverse Indian college student photography, soft sky-blue overlay "
    "for crisp readability, 'Where Students Connect, Create & Lead.' serif headline, dual CTAs "
    "(Explore Opportunities & Discover InteractUp), a 3-slide carousel indicator, sculpted curved "
    "section transition, and a lightweight Three.js particle network."
)
add_bullet(
    doc,
    "Sticky Navigation & Mobile Drawer: ",
    "Minimal top navigation (Home, About, Programs, Opportunities, Campus Network, Partners) with "
    "a dark navy 'Join InteractUp' pill CTA, opaque scroll backdrop, smooth anchored scrolling, "
    "and an accessible mobile hamburger menu."
)
add_bullet(
    doc,
    "About InteractUp: ",
    "Editorial mission and vision presentation explaining how InteractUp bridges traditional "
    "academics and real-world execution through free peer-led speaking, debate, and leadership practice."
)
add_bullet(
    doc,
    "Programs & Initiatives (Interactive Modals): ",
    "Asymmetric editorial rows showcasing Connect Circles, InteractUp International, InteractUp Social, "
    "and University Immersion & Campus Chapters, each equipped with a 'Learn More' detail modal."
)
add_bullet(
    doc,
    "Interactive Opportunity Discovery: ",
    "Category filtering across All, Competitions, Live Projects, Workshops & Events, and Leadership "
    "Opportunities — linking directly to the official InteractUp portal."
)
add_bullet(
    doc,
    "Interactive 3D Campus Network (Three.js): ",
    "A meaningful 3D ecosystem constellation featuring a deep-navy meridian core globe symbolizing "
    "InteractUp's global youth reach, curved connecting arcs with animated flowing light pulses, "
    "interactive projected floating labels synced to 3D space, active pillar halo highlighting, "
    "and a synchronized detail panel (no invented partner-college names)."
)
add_bullet(
    doc,
    "Partners, Community in Action & Closing CTA: ",
    "Collaboration pathways for Colleges & Universities, Companies & Brands, and Youth Organizations, "
    "editorial activity highlights, a 'Your Next Chapter Starts Here.' closing section, and a dark navy footer."
)

# === 3. TECHNICAL ARCHITECTURE & PERFORMANCE ===
add_heading_styled(doc, "3. Technical Architecture & Performance")

add_bullet(doc, "Framework & Language: ", "Next.js (App Router), React, TypeScript")
add_bullet(doc, "Styling & Typography: ", "Isolated scoped editorial CSS (interactup.css) preventing dark-theme leakage, plus Google Fonts (Cormorant Garamond and Plus Jakarta Sans)")
add_bullet(doc, "3D & Interactive Graphics: ", "Three.js for lightweight hero connection nodes and the interactive 3D Campus Network ecosystem")
add_bullet(doc, "Icons: ", "Lucide React")
add_bullet(
    doc,
    "Performance Optimizations: ",
    "Compressed hero and community photographs (~4× smaller file sizes), dynamic client-side loading "
    "for WebGL modules, lazy mounting of the 3D Campus Network via IntersectionObserver, automatic "
    "off-screen animation pausing to eliminate background GPU/CPU load, capped DPR, native lazy "
    "loading for below-the-fold images, and full prefers-reduced-motion support."
)

# === 4. DEVELOPMENT & AI TOOLS DISCLOSURE ===
add_heading_styled(doc, "4. Development & AI Tools Disclosure")

add_body(
    doc,
    "In accordance with the hackathon's transparency requirements, the following development and "
    "AI-assisted tools were used during the creation of this project:"
)

add_bullet(
    doc,
    "AI Coding & Design Assistance: ",
    "Google Antigravity (AI pair-programming and agentic development assistant) was used for "
    "architecture planning, component implementation, CSS layout refinement, Three.js scene "
    "optimization, and automated browser visual verification."
)
add_bullet(
    doc,
    "AI Image Generation: ",
    "Original editorial-style photography depicting diverse Indian college students collaborating "
    "on campus and speaking in a university auditorium was generated specifically for this redesign "
    "and optimized locally for web performance."
)
add_bullet(
    doc,
    "Public Information Research: ",
    "Web search was used to verify InteractUp's actual programs, mission, and opportunity categories "
    "from interactup.in and public competition listings (such as Unstop) so that no fabricated claims, "
    "statistics, or partner names were introduced."
)
add_bullet(
    doc,
    "Human Review & Submission: ",
    "Final review, public link configuration, deployment, walkthrough recording, and hackathon "
    "submission are completed and verified by the submitting participant/team."
)

# === SUBMISSION CHECKLIST ===
add_heading_styled(doc, "5. Pre-Submission Checklist", size=12, color=NAVY, space_before=14, space_after=6)
checks = [
    "All four links in Section 1 replaced with real, publicly accessible URLs.",
    "Every link tested in an incognito/private browser window (no login required).",
    "Walkthrough video clearly demonstrates navigation, hero carousel, opportunity filtering, and 3D Campus Network.",
    "Exported/saved cleanly as a single Word document (.docx).",
]
for c in checks:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(f"☐  {c}")
    r.font.name = "Calibri"
    r.font.size = Pt(10)
    r.font.color.rgb = DARK_TEXT

output_path = r"c:\Users\sanjay\Downloads\research\InteractUp_NEXUS_Submission.docx"
doc.save(output_path)
print("SAVED:", output_path)

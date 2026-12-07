"""ACM-style DOCX renderer matching the official ACM submission template.

Specifications taken from word/styles.xml and word/document.xml of the official
acm_submission_template.docx (single-column manuscript version):

  page            Letter 8.5 x 11 in
  margins         top 1760 twips (1.222"), right 2040 (1.417"), bottom 2840 (1.972"),
                  left 1440 (1.0")
  Title_document  Linux Biolinum O 12 pt bold, line 360 atLeast, spacing after 0
  Head1           Linux Biolinum O 9 pt bold, before 320, after 60, line 225 atLeast
  Head2           Linux Biolinum O 9 pt bold, before 240, after 60
  Para            Linux Libertine O 9 pt, first line indent 240, justified,
                  line 270 atLeast, spacing after 0
  PostHeadPara    Para without the first-line indent
  FigureCaption   Linux Biolinum O 8 pt, centred, before 60, after 180, line 200
  TableCaption    Linux Biolinum O 8 pt, centred, keepNext, before 180, after 120
  TableCell       Linux Libertine O 8 pt, line 220 atLeast
  Abstract        8 pt (not used: the assignment omits the abstract)
  ListParagraph   9 pt, numbering, before 120, after 120, line 270

The assignment asks for the ACM single-column Word format without author
affiliation, abstract, CCS concepts, keywords or publication information, so
those parts of the template are deliberately omitted.
"""

import os
import re
import subprocess
import sys

from docx.opc.constants import RELATIONSHIP_TYPE as RT

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor, Twips

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "report-assets")
OUT_BASE = os.path.join(ROOT, "undergraduate-team1-assignment2-report")

SERIF = "Linux Libertine O"
SANS = "Linux Biolinum O"

INK = RGBColor(0x00, 0x00, 0x00)

# twips, straight from the template's sectPr
PAGE_W, PAGE_H = 12240, 15840
TEXT_WIDTH_IN = (12240 - 1440 - 1990) / 1440.0   # 6.12"
# Measured from the ACM-published rendered sample
# (uist.acm.org/2025/.../word-one-column-submission-sample.pdf):
# text box 6.12" x 9.25", i.e. L 1.00", R 1.38", T 1.27", B 0.49".
# The template's sectPr lists a 1.97" bottom margin, but that reserves space for
# the first-page copyright block and does not match the rendered output.
MARGIN_TOP, MARGIN_RIGHT, MARGIN_BOTTOM, MARGIN_LEFT = 1830, 1990, 706, 1440


def _set_run_fonts(run, font, size_pt, bold=False, italic=False):
    run.font.name = font
    run.font.size = Pt(size_pt)
    run.bold = bold
    run.italic = italic
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs"):
        rFonts.set(qn(attr), font)
    rFonts.set(qn("w:eastAsia"), "Times New Roman")


def _para_format(p, *, before=0, after=0, line=None, line_rule="atLeast",
                 first_line=None, justified=True, center=False, keep_next=False,
                 keep_lines=False):
    pf = p.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    if line is not None:
        pf.line_spacing = Pt(line)
        pPr = p._p.get_or_add_pPr()
        spacing = pPr.find(qn("w:spacing"))
        if spacing is None:
            spacing = OxmlElement("w:spacing")
            pPr.append(spacing)
        spacing.set(qn("w:line"), str(int(line * 20)))
        spacing.set(qn("w:lineRule"), line_rule)
    if first_line is not None:
        pf.first_line_indent = Pt(first_line)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER if center else (
        WD_ALIGN_PARAGRAPH.JUSTIFY if justified else WD_ALIGN_PARAGRAPH.LEFT)
    if keep_next:
        pf.keep_with_next = True
    if keep_lines:
        pf.keep_together = True


# --------------------------------------------------------------------------- #
# block renderers
# --------------------------------------------------------------------------- #

def title(doc, text):
    p = doc.add_paragraph()
    _para_format(p, before=0, after=0, line=18, justified=False)
    _set_run_fonts(p.add_run(text), SANS, 12, bold=True)
    return p


def subtitle(doc, text):
    p = doc.add_paragraph()
    _para_format(p, before=6, after=6, line=11.25, justified=False)
    _set_run_fonts(p.add_run(text), SANS, 9)
    return p


def heading1(doc, text, *, page_break_before=False):
    text = text.upper()
    p = doc.add_paragraph()
    _para_format(p, before=16, after=3, line=11.25, justified=False, keep_next=True)
    if page_break_before:
        p.paragraph_format.page_break_before = True
    _set_run_fonts(p.add_run(text), SANS, 9, bold=True)
    return p


def heading2(doc, text):
    p = doc.add_paragraph()
    _para_format(p, before=12, after=3, line=11.25, justified=False, keep_next=True)
    _set_run_fonts(p.add_run(text), SANS, 9, bold=True)
    return p


def _add_hyperlink(paragraph, url, text, size_pt=9, font=None):
    """Append a real, clickable hyperlink run to a paragraph."""
    part = paragraph.part
    r_id = part.relate_to(url, RT.HYPERLINK, is_external=True)

    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)

    run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    rFonts = OxmlElement("w:rFonts")
    f = font or SERIF
    for attr in ("w:ascii", "w:hAnsi", "w:cs"):
        rFonts.set(qn(attr), f)
    rFonts.set(qn("w:eastAsia"), "Times New Roman")
    rPr.append(rFonts)
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), str(int(size_pt * 2)))
    rPr.append(sz)
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "1155CC")
    rPr.append(color)
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    rPr.append(u)
    run.append(rPr)

    t = OxmlElement("w:t")
    t.set(qn("xml:space"), "preserve")
    t.text = text
    run.append(t)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)
    return hyperlink


def _break_long_urls(p):
    """Let long URLs wrap inside a paragraph.

    Word/LibreOffice only break at spaces, so a 150-character share link that
    starts near the end of a line does not fit and pushes the whole paragraph to
    the next page. Zero-width spaces at natural URL boundaries give the layout
    engine break opportunities without changing what the reader sees.
    """
    import re
    zwsp = "\u200b"
    for run in p.runs:
        if "://" not in run.text:
            continue
        text = run.text
        url_pattern = re.compile(r"[a-zA-Z][a-zA-Z0-9+.-]*://\S+")

        def add_breaks(m):
            url = m.group(0)
            for ch in ("/", "-", "_", "?", "&", "=", ":", "."):
                url = url.replace(ch, ch + zwsp)
            return url

        run.text = url_pattern.sub(add_breaks, text)


URL_RE = re.compile(r"[a-zA-Z][a-zA-Z0-9+.-]*://[^\s]+")


def _para_with_links(doc, text, *, first_indent=True, keep_next=False,
                     justified=True, size_pt=9, font=None):
    """Render a paragraph, turning any URL into a real clickable hyperlink.

    The visible text is the URL verbatim: no zero-width padding, so copying the
    link out of the PDF yields a usable URL.
    """
    p = doc.add_paragraph()
    _para_format(p, before=0, after=0, line=13.0,
                 first_line=12 if first_indent else 0,
                 keep_next=keep_next, justified=justified)

    pos = 0
    for m in URL_RE.finditer(text):
        if m.start() > pos:
            _set_run_fonts(p.add_run(text[pos:m.start()]), font or SERIF, size_pt)
        _add_hyperlink(p, m.group(0), m.group(0), size_pt=size_pt, font=font)
        pos = m.end()
    if pos < len(text):
        _set_run_fonts(p.add_run(text[pos:]), font or SERIF, size_pt)
    if not text:
        _set_run_fonts(p.add_run(""), font or SERIF, size_pt)
    return p


def para(doc, text, *, first_indent=True, keep_next=False, justified=True):
    return _para_with_links(doc, text, first_indent=first_indent,
                            keep_next=keep_next, justified=justified)


def link_para(doc, label, url, display=None):
    """A "<label>: <clickable text>" line.

    `display` lets a very long URL be shown with readable link text while the
    hyperlink target stays the full address.
    """
    p = doc.add_paragraph()
    _para_format(p, before=0, after=0, line=13.0, first_line=0, justified=False)
    _set_run_fonts(p.add_run(f"{label}: "), SERIF, 9)
    _add_hyperlink(p, url, display or url, size_pt=9)
    return p


def bullets(doc, items):
    for i, item in enumerate(items):
        p = doc.add_paragraph()
        _para_format(p, before=0, after=0, line=13.0, first_line=0)
        p.paragraph_format.left_indent = Pt(18)
        p.paragraph_format.first_line_indent = Pt(-9)
        _set_run_fonts(p.add_run("\u2022\t"), SERIF, 9)
        pos = 0
        for m in URL_RE.finditer(item):
            if m.start() > pos:
                _set_run_fonts(p.add_run(item[pos:m.start()]), SERIF, 9)
            _add_hyperlink(p, m.group(0), m.group(0), size_pt=9)
            pos = m.end()
        if pos < len(item):
            _set_run_fonts(p.add_run(item[pos:]), SERIF, 9)


def caption(doc, text, *, kind="figure"):
    p = doc.add_paragraph()
    if kind == "figure":
        _para_format(p, before=3, after=9, line=10, justified=False, center=False)
    else:
        _para_format(p, before=9, after=6, line=10, justified=False, center=True,
                     keep_next=True)
    m = re.match(r"^((?:Fig\.|Table)\s+\d+\.)\s*(.*)$", text)
    if m:
        _set_run_fonts(p.add_run(m.group(1) + " "), SERIF, 8.5, bold=True)
        _set_run_fonts(p.add_run(m.group(2)), SERIF, 8.5)
    else:
        _set_run_fonts(p.add_run(text), SERIF, 8.5)
    return p


def figure(doc, spec):
    p = doc.add_paragraph()
    _para_format(p, before=6, after=0, line=12, justified=False, center=True,
                 keep_next=True)
    w = min(spec["width"], TEXT_WIDTH_IN)
    p.add_run().add_picture(spec["path"], width=Inches(w))
    caption(doc, spec["caption"], kind="figure")


def consent(doc, spec):
    """Embed a scanned consent form on its own page, scaled to fit the text block."""
    path = spec["path"]
    if not os.path.exists(path) and spec.get("alt"):
        alt = os.path.join(os.path.dirname(path), spec["alt"])
        if os.path.exists(alt):
            path = alt

    doc.add_page_break()
    if spec.get("heading"):
        hp = doc.add_paragraph()
        _para_format(hp, before=0, after=4, line=11.25, justified=False, keep_next=True)
        _set_run_fonts(hp.add_run(spec["heading"]), SANS, 9, bold=True)
    if os.path.exists(path):
        from PIL import Image
        with Image.open(path) as im:
            aspect = im.height / im.width
        # the text block is 9.25" tall; reserve 0.55" for the heading and caption
        max_h = 8.65 if not spec.get("heading") else 8.25
        width = min(5.9, max_h / aspect)
        p = doc.add_paragraph()
        _para_format(p, before=0, after=4, line=10, justified=False, center=True,
                     keep_next=True)
        p.add_run().add_picture(path, width=Inches(width))
        caption(doc, spec["caption"], kind="figure")
    else:
        t = doc.add_table(rows=1, cols=1)
        t.style = "Table Grid"
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        cell = t.rows[0].cells[0]
        cell.text = ""
        _shade(cell, "FFF4CE")
        for line in ("INSERT SCAN HERE: " + os.path.basename(spec["path"]),
                     "", spec["caption"]):
            p = cell.add_paragraph()
            _para_format(p, before=6, after=6, line=12, justified=False, center=True)
            _set_run_fonts(p.add_run(line), SERIF, 9, bold=bool(line))


def _set_acm_table_borders(table):
    tblPr = table._tbl.tblPr
    existing = tblPr.find(qn("w:tblBorders"))
    if existing is not None:
        tblPr.remove(existing)
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = OxmlElement(f"w:{edge}")
        if edge in ("top", "bottom", "insideH"):
            border.set(qn("w:val"), "single")
            border.set(qn("w:sz"), "4")
            border.set(qn("w:space"), "0")
            border.set(qn("w:color"), "808080")
        else:
            border.set(qn("w:val"), "nil")
        borders.append(border)
    tblPr.append(borders)


def _shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hexcolor)
    tcPr.append(shd)


def _fixed_layout(table, widths):
    tblPr = table._tbl.tblPr
    for tag in ("w:tblLayout", "w:tblW"):
        for el in tblPr.findall(qn(tag)):
            tblPr.remove(el)
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tblPr.append(layout)
    w = OxmlElement("w:tblW")
    w.set(qn("w:type"), "dxa")
    w.set(qn("w:w"), str(int(sum(widths) * 1440)))
    tblPr.append(w)
    grid = table._tbl.find(qn("w:tblGrid"))
    if grid is not None:
        for gc, cw in zip(grid.findall(qn("w:gridCol")), widths):
            gc.set(qn("w:w"), str(int(cw * 1440)))


def table(doc, spec):
    caption(doc, spec["caption"], kind="table")
    cols, rows = spec["cols"], spec["rows"]
    widths = list(spec["widths"])
    total = sum(widths)
    if total > TEXT_WIDTH_IN:                 # keep tables inside the text block
        widths = [w * TEXT_WIDTH_IN / total for w in widths]
    t = doc.add_table(rows=1, cols=len(cols))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    _set_acm_table_borders(t)

    hdr = t.rows[0].cells
    for i, c in enumerate(cols):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        _para_format(p, before=1, after=1, line=11, justified=False)
        _set_run_fonts(p.add_run(c), SERIF, 8, bold=True)
        # repeat the header row when a table breaks across pages
        trPr = t.rows[0]._tr.get_or_add_trPr()
        th = OxmlElement("w:tblHeader")
        trPr.append(th)

    for row in rows:
        cells = t.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            _para_format(p, before=0.5, after=0.5, line=9.5, justified=False)
            _set_run_fonts(p.add_run(val), SERIF, 8)

    for row in t.rows:
        for i, cw in enumerate(widths):
            row.cells[i].width = Inches(cw)
    _fixed_layout(t, widths)

    return t


def note(doc, text):
    t = doc.add_table(rows=1, cols=1)
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = t.rows[0].cells[0]
    cell.text = ""
    _shade(cell, "FFF4CE")
    p = cell.paragraphs[0]
    _para_format(p, before=2, after=2, line=11, justified=False)
    _set_run_fonts(p.add_run(text), SERIF, 8, bold=True)
    spacer = doc.add_paragraph()
    _para_format(spacer, before=0, after=0, line=6, justified=False)


def page_number_footer(section):
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _para_format(p, before=0, after=0, line=11, justified=False, center=True)

    def styled(run):
        _set_run_fonts(run, SERIF, 9)

    r1 = p.add_run(); styled(r1)
    b = OxmlElement("w:fldChar"); b.set(qn("w:fldCharType"), "begin"); r1._r.append(b)

    r2 = p.add_run(); styled(r2)
    it = OxmlElement("w:instrText"); it.set(qn("xml:space"), "preserve")
    it.text = " PAGE   \\* MERGEFORMAT "; r2._r.append(it)

    r3 = p.add_run(); styled(r3)
    s = OxmlElement("w:fldChar"); s.set(qn("w:fldCharType"), "separate"); r3._r.append(s)

    r4 = p.add_run("1"); styled(r4)

    r5 = p.add_run(); styled(r5)
    e = OxmlElement("w:fldChar"); e.set(qn("w:fldCharType"), "end"); r5._r.append(e)


def new_document():
    doc = Document()
    # strip the default styles' Arial-ish defaults so ours win
    style = doc.styles["Normal"]
    style.font.name = SERIF
    style.font.size = Pt(9)
    rPr = style.element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts"); rPr.insert(0, rFonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs"):
        rFonts.set(qn(attr), SERIF)
    rFonts.set(qn("w:eastAsia"), "Times New Roman")

    sec = doc.sections[0]
    sec.page_width = Twips(PAGE_W)
    sec.page_height = Twips(PAGE_H)
    sec.top_margin = Twips(MARGIN_TOP)
    sec.right_margin = Twips(MARGIN_RIGHT)
    sec.bottom_margin = Twips(MARGIN_BOTTOM)
    sec.left_margin = Twips(MARGIN_LEFT)
    sec.header_distance = Twips(706)
    sec.footer_distance = Twips(706)
    return doc, sec

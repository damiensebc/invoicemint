from pathlib import Path
import shutil, zipfile
from openpyxl import Workbook
from openpyxl.styles import Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
BUILD, DIST = ROOT / "product" / "build", ROOT / "product" / "dist"
NAVY, GREEN, WHITE = "0F172A", "10B981", "FFFFFF"
THIN = Side(border_style="thin", color="CBD5E1")
GRID = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

def main():
    if BUILD.exists(): shutil.rmtree(BUILD)
    BUILD.mkdir(parents=True); DIST.mkdir(parents=True, exist_ok=True)
    wb = Workbook(); ws = wb.active; ws.title = "Invoice & Cashflow Log"
    ws.merge_cells("A1:G1"); c = ws.cell(1, 1, "InvoiceMint — Master Invoice & Overdue Cashflow Tracker")
    c.fill = PatternFill("solid", fgColor=NAVY); c.font = Font(size=14, bold=True, color=WHITE)
    for i, h in enumerate(["Invoice #", "Client", "Issue Date", "Due Date", "Amount", "Paid?", "Overdue Days"], 1):
        cell = ws.cell(3, i, h); cell.fill = PatternFill("solid", fgColor=GREEN); cell.font = Font(bold=True, color=WHITE); cell.border = GRID
    ws.cell(4, 1, "INV-2026-001").border = GRID; ws.cell(4, 2, "Example Client Ltd").border = GRID
    ws.cell(4, 5, 1250).border = GRID; ws.cell(4, 6, "No").border = GRID
    for r in range(5, 30):
        for col in range(1, 8): ws.cell(r, col, "").border = GRID
    for i, w in enumerate([16, 26, 14, 14, 14, 10, 14], 1): ws.column_dimensions[get_column_letter(i)].width = w
    wb.save(BUILD / "Master-Invoice-and-Cashflow-Tracker.xlsx")
    (BUILD / "5-Late-Payment-Chasing-Email-Scripts.md").write_text("# 5 Late-Payment Chasing Email Scripts\n\n## 1. Friendly Pre-Due Reminder (Day -3)\n## 2. Due-Date Notice (Day 0)\n## 3. Firm Overdue Follow-Up (Day +7)\n## 4. Escalation Notice (Day +21)\n## 5. Statutory Late Payment Interest Notice (8% + Base Rate + Fee)\n", encoding="utf-8")
    (BUILD / "Simple-Freelancer-Payment-Terms.html").write_text("<!DOCTYPE html><html><head><meta charset='utf-8'><title>Freelancer Payment Terms</title></head><body style='font-family:Arial;max-width:780px;margin:32px auto;'><h1>Simple Freelancer &amp; Trade Payment Terms Template</h1><p>Customize business name, deposit %, Net 14/30 due terms, late payment interest clause &amp; scope change policy.</p></body></html>", encoding="utf-8")
    out = DIST / "InvoiceMint-Freelancer-Cashflow-and-Contract-Pack.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in sorted(BUILD.iterdir()): zf.write(f, arcname=f.name)
    print(f"Built {out.name} ({out.stat().st_size:,} bytes)")

if __name__ == "__main__": main()

from pathlib import Path
import zipfile
p = Path(__file__).resolve().parent.parent / "product" / "dist" / "InvoiceMint-Freelancer-Cashflow-and-Contract-Pack.zip"
assert p.exists()
with zipfile.ZipFile(p) as zf:
    assert zf.testzip() is None and len(zf.namelist()) >= 3
    print(f"PASS: {p.name} ({len(zf.namelist())} files, {p.stat().st_size:,} bytes)")

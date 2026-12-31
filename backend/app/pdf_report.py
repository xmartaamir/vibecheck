"""Real branded PDF report generation (stdlib only, multi-page)."""
import textwrap

def _esc(t):
    return str(t).replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

def build_pdf(scan, findings, counts, user) -> bytes:
    lines = []
    def add(text="", size=11, bold=False, color="0.1 0.1 0.2"):
        lines.append((str(text), size, bold, color))
    add("VibeCheck — Security Report", 22, True, "0.05 0.35 0.75")
    add("Scan. Secure. Grow.  |  AI Website Security Scanner", 11, False, "0.35 0.4 0.5")
    add("")
    add(f"Domain: {scan.domain.hostname if scan.domain else '-'}", 13, True)
    add(f"Score: {scan.score if scan.score is not None else '-'}/100    Status: {scan.status}")
    add(f"Prepared for: {user.email}  (plan: {user.plan_name})")
    add(f"Completed: {scan.completed_at.isoformat() if scan.completed_at else '-'}")
    add("")
    add("Severity summary", 14, True)
    for sev in ("critical", "high", "medium", "low"):
        add(f"  {sev.capitalize()}: {counts.get(sev, 0)}")
    add("")
    add("Findings", 14, True)
    if not findings:
        add("No findings in the checks that ran.")
    for i, f in enumerate(findings, 1):
        add("")
        add(f"{i}. [{f.severity.upper()}] {f.title}", 12, True)
        for label, value in (("Evidence", f.evidence), ("Why it matters", f.risk)):
            for chunk in textwrap.wrap(f"{label}: {value}", 95):
                add("   " + chunk, 10)
        add("   Fix steps:", 10, True)
        for step in (f.fix_steps or []):
            for chunk in textwrap.wrap(f"- {step}", 92):
                add("     " + chunk, 10)
        for chunk in textwrap.wrap(f"AI fix prompt: {f.ai_fix_prompt}", 95):
            add("   " + chunk, 9, False, "0.3 0.3 0.45")
    add("")
    add("A clean result does not prove your app is secure. VibeCheck runs", 9, False, "0.45 0.45 0.5")
    add("read-only external checks only. Secrets in this report are masked.", 9, False, "0.45 0.45 0.5")

    # Paginate: ~46 lines/page
    pages = [lines[i:i+46] for i in range(0, len(lines), 46)] or [[("VibeCheck", 20, True, "0 0 0")]]
    objects = []
    def obj(body: bytes) -> int:
        objects.append(body); return len(objects)
    font1 = obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    font2 = obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")
    page_ids = []
    content_ids = []
    for page in pages:
        stream = ["BT"]
        y = 800
        for text, size, bold, color in page:
            stream.append(f"/{'F2' if bold else 'F1'} {size} Tf {color} rg 48 {y} Td ({_esc(text)}) Tj -48 -{y} Td")
            y -= max(14, size + 5)
        stream.append("ET")
        data = "\n".join(stream).encode("latin-1", "replace")
        content_ids.append(obj(b"<< /Length %d >>\nstream\n" % len(data) + data + b"\nendstream"))
        page_ids.append(None)
    kids = []
    for i, cid in enumerate(content_ids):
        pid = obj(f"<< /Type /Page /Parent PAGES /MediaBox [0 0 595 842] "
                  f"/Contents {cid} 0 R /Resources << /Font << /F1 {font1} 0 R /F2 {font2} 0 R >> >> >>".encode())
        page_ids[i] = pid; kids.append(f"{pid} 0 R")
    pages_id = obj(f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>".encode())
    # fix parent refs
    for pid in page_ids:
        objects[pid-1] = objects[pid-1].replace(b"PAGES", str(pages_id).encode())
    catalog_id = obj(f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode())

    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects)+1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objects)+1} /Root {catalog_id} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)

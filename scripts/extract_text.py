"""Bounded stdlib-first text extractor for uploaded DOCX and PDF scripts."""

import json
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

MAX_CHARS = 24_000


def extract_docx(path: Path) -> str:
    with zipfile.ZipFile(path, "r") as zf:
        if "word/document.xml" not in zf.namelist():
            return ""
        xml_bytes = zf.read("word/document.xml")
    root = ET.fromstring(xml_bytes)
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    paragraphs: list[str] = []
    for p in root.findall(".//w:p", ns):
        parts = [t.text for t in p.findall(".//w:t", ns) if t.text]
        line = "".join(parts).strip()
        if line:
            paragraphs.append(line)
    return "\n".join(paragraphs)[:MAX_CHARS]


def extract_pdf(path: Path) -> str:
    try:
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(str(path))
        chunks = []
        total = 0
        for page in reader.pages[:60]:
            txt = (page.extract_text() or "").strip()
            if txt:
                chunks.append(txt)
                total += len(txt)
                if total >= MAX_CHARS:
                    break
        return "\n\n".join(chunks)[:MAX_CHARS]
    except Exception:
        pass

    try:
        import fitz  # type: ignore

        doc = fitz.open(str(path))
        chunks = []
        total = 0
        for page in doc[:60]:
            txt = (page.get_text("text") or "").strip()
            if txt:
                chunks.append(txt)
                total += len(txt)
                if total >= MAX_CHARS:
                    break
        doc.close()
        return "\n\n".join(chunks)[:MAX_CHARS]
    except Exception:
        return ""


def main() -> None:
    if len(sys.argv) < 2:
        print(json.dumps({"text": ""}))
        return
    file_path = Path(sys.argv[1])
    ext = file_path.suffix.lower()
    text = ""
    try:
        if ext == ".docx":
            text = extract_docx(file_path)
        elif ext == ".pdf":
            text = extract_pdf(file_path)
    except Exception:
        text = ""
    print(json.dumps({"text": text}, ensure_ascii=False))


if __name__ == "__main__":
    main()

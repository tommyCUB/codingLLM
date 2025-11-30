# -*- coding: utf-8 -*-
# All comments and error messages in English as requested.
import os, re, json, yaml, uuid
from pathlib import Path
from typing import List, Dict
from pypdf import PdfReader
from docx import Document
import chromadb
from chromadb.utils import embedding_functions
from pdfminer.high_level import extract_text
import pandas as pd


DATA_RAW = Path("data_raw")
DATA_CLEAN = Path("data_clean")
INDEX_DIR = Path("index")
CFG = Path("cfg/sources.yaml")

# Local embedding model, small and fast
 #model_name="multi-qa-MiniLM-L6-cos-v1"
EMB = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name="multi-qa-MiniLM-L6-cos-v1"
)

# Simple regexes to help chunk boundaries for codebooks
H1 = re.compile(r"^\s*[A-Z0-9\.\- ]{5,}\s*$")
ICD_CODE = re.compile(r"\b([A-TV-Z]\d{2}(\.\d{1,4})?)\b")      # ICD-10-CM
CPT_CODE = re.compile(r"\b(\d{5})\b")                          # CPT (00000–99999)
HCPCS_CODE = re.compile(r"\b([A-V]\d{4})\b")                   # HCPCS Level II

def read_pdf(path: Path) -> str:
    try:
        text = extract_text(str(path))
        # Normalize weird spacing that breaks codes like E 11 .9 → E11.9
        text = re.sub(r"([A-Z])\s?(\d{2})\s?\.\s?(\d)", r"\1\2.\3", text)
        text = re.sub(r"([A-Z])\s?(\d{2})\s?(\d)", r"\1\2\3", text)
        return text
    except Exception as e:
        print(f"[ERROR] Could not extract text from {path}: {e}")
        return ""

def read_docx(path: Path) -> str:
    doc = Document(str(path))
    return "\n".join(p.text for p in doc.paragraphs)

def canonicalize_text(txt: str) -> str:
    # Basic clean-up for PDFs: spacing, repeated headers/footers heuristics
    txt = re.sub(r"[ \t]+", " ", txt)
    txt = re.sub(r"\n{3,}", "\n\n", txt)
    return txt.strip()

def split_into_chunks(txt: str, max_tokens_approx=800) -> list[str]:
    """
    Custom splitter for ICD/CPT/HCPCS books.
    Ensures that each code line (I10, E11.9, 99213, A0428, etc.)
    stays together with its following description and nearby context.
    """

    lines = [l.strip() for l in txt.split("\n") if l.strip()]
    chunks = []
    buf = []

    # Detect code start
    code_pattern = re.compile(r"^([A-TV-Z]\d{2}(\.\d{1,4})?|[A-V]\d{4}|\d{5})\b")

    def flush():
        if buf:
            chunk_text = " ".join(buf).strip()
            if chunk_text:
                chunks.append(chunk_text)

    for i, line in enumerate(lines):
        # If this line starts with a code like "I10" or "E11.9" or "99213"
        if code_pattern.match(line):
            flush()
            buf = [line]
        else:
            buf.append(line)

        # Limit chunk size to avoid embedding overflow
        if sum(len(l) for l in buf) // 4 > max_tokens_approx:
            flush()
            buf = []

    flush()
    return chunks


def detect_code_kinds(text: str) -> List[str]:
    kinds = set()
    if ICD_CODE.search(text): kinds.add("icd10cm")
    if CPT_CODE.search(text): kinds.add("cpt")
    if HCPCS_CODE.search(text): kinds.add("hcpcs")
    return sorted(list(kinds))

def main():
    DATA_CLEAN.mkdir(parents=True, exist_ok=True)
    INDEX_DIR.mkdir(parents=True, exist_ok=True)

    with open(CFG, "r", encoding="utf-8") as f:
        sources = yaml.safe_load(f)

    client = chromadb.PersistentClient(path=str(INDEX_DIR))
    coll = client.get_or_create_collection(
        name="billing_coding_lib",
        embedding_function=EMB,
        metadata={"desc": "Billing & Coding Library"}
    )

    for src in sources:
        p = Path(src["path"])
        if not p.exists():
            print(f"[WARN] Missing file: {p}")
            continue

        print(f"[INGEST] {p.name} ...")
        if p.suffix.lower() == ".pdf":
            raw = read_pdf(p)
        elif p.suffix.lower() == ".docx":
            raw = read_docx(p)
        elif p.suffix.lower() == ".txt":
            # Simple plain text
            raw = p.read_text(encoding="utf-8", errors="ignore")
        elif p.suffix.lower() in (".xlsx", ".csv"):
            try:
                df = pd.read_excel(p, dtype=str) if p.suffix.lower() == ".xlsx" else pd.read_csv(p, dtype=str, low_memory=False)

                # Convert all cells to strings and join as paragraphs
                raw = "\n".join(df.astype(str).apply(" ".join, axis=1).tolist())
            except Exception as e:
                print(f"[ERROR] Could not read spreadsheet {p.name}: {e}")
                continue
        else:
            print(f"[SKIP] Unsupported: {p.suffix}")
            continue

        clean = canonicalize_text(raw)
        out_txt = DATA_CLEAN / (p.stem + ".txt")
        out_txt.write_text(clean, encoding="utf-8")

        chunks = split_into_chunks(clean, max_tokens_approx=700)
        print(f"[INFO] {len(chunks)} chunks")

        ids, docs, metas = [], [], []
        for i, ch in enumerate(chunks):
            uid = f"{p.stem}-{uuid.uuid4().hex[:12]}"
            ids.append(uid)
            docs.append(ch)
            meta = {
                "source_name": src.get("source_name"),
                "path": str(p),
                "edition": src.get("edition"),
                "publisher": src.get("publisher"),
                "type": src.get("type"),
                "jurisdiction": src.get("jurisdiction"),
                "effective_date": src.get("effective_date"),
                "chunk_index": i,
                "code_kinds": ", ".join(detect_code_kinds(ch))
            }
            metas.append(meta)

                # ChromaDB has a max batch size (~83k); safer to add in smaller chunks
        BATCH_SIZE = 5000

        # Convert any unsupported metadata values
        for m in metas:
            for k, v in m.items():
                if isinstance(v, list):
                    m[k] = ", ".join(map(str, v))
                elif not isinstance(v, (str, int, float, bool)) and v is not None:
                    m[k] = str(v)

        # Add in batches
        for start in range(0, len(ids), BATCH_SIZE):
            end = start + BATCH_SIZE
            print(f"[INFO] Adding batch {start}–{end} ...")
            coll.add(
                ids=ids[start:end],
                documents=docs[start:end],
                metadatas=metas[start:end],
            )

        print(f"[DONE] Indexed {len(ids)} chunks.")

if __name__ == "__main__":
    main()

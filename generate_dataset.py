# -*- coding: utf-8 -*-
# Generates a testing dataset of 1500 ICD/CPT/HCPCS codes using your Chroma embeddings.

import json
import random
import chromadb
from pathlib import Path

OUTPUT_CODES = "dataset_codes.jsonl"
OUTPUT_DESCRIPTIONS = "dataset_descriptions.jsonl"
TOTAL_DATASET_SIZE = 1500  # number of examples to generate

# ------------------- Load Chroma -------------------
client = chromadb.PersistentClient(path="index")

def get_coll(name):
    try:
        return client.get_collection(name)
    except Exception:
        return None

icd_coll = get_coll("icd10cm") or get_coll("billing_coding_lib")
cpt_coll = get_coll("cpt")
hcpcs_coll = get_coll("hcpcs")

collections = {
    "icd10cm": icd_coll,
    "cpt": cpt_coll,
    "hcpcs": hcpcs_coll,
}

# ------------------- Extract documents -------------------
def extract_docs(coll):
    if not coll:
        return []
    try:
        all = coll.get(include=["documents", "metadatas"])
        docs = all.get("documents", [])
        metas = all.get("metadatas", [])
        out = []

        for dlist, mlist in zip(docs, metas):
            for d, m in zip(dlist, mlist):
                if not isinstance(d, str):
                    continue
                code = m.get("code") or m.get("Code") or ""
                desc = d.strip().split("\n")[0]

                if len(code) < 2:
                    continue

                out.append({
                    "code": code.strip(),
                    "description": desc.strip(),
                    "source": m.get("source_name", "unknown"),
                })
        return out
    except Exception as e:
        print("Error extracting:", e)
        return []

# ------------------- Build dataset -------------------
all_items = []

for name, coll in collections.items():
    print(f"Loading from: {name} ...")
    entries = extract_docs(coll)
    all_items.extend(entries)

print("Total extracted entries:", len(all_items))

# Shuffle and pick 1500
random.shuffle(all_items)
dataset = all_items[:TOTAL_DATASET_SIZE]

# Split every example into:
# dataset_codes.jsonl       → code → description
# dataset_descriptions.jsonl→ description → code

with open(OUTPUT_CODES, "w", encoding="utf-8") as f_code, open(OUTPUT_DESCRIPTIONS, "w", encoding="utf-8") as f_desc:
    for item in dataset:
        code = item["code"]
        desc = item["description"]

        # CODE -> DESCRIPTION
        f_code.write(json.dumps({
            "code": code,
            "expected_description": desc
        }) + "\n")

        # DESCRIPTION -> CODE
        f_desc.write(json.dumps({
            "description": desc,
            "expected_code": code
        }) + "\n")

print("\nDONE ✓")
print("Generated files:")
print(f" - {OUTPUT_CODES}")
print(f" - {OUTPUT_DESCRIPTIONS}")
print("\nEach contains ~{TOTAL_DATASET_SIZE} testing examples.")

import re
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
import requests
import chromadb
import json
import yaml
import random
import time
from sentence_transformers import SentenceTransformer, util
from typing import Optional

# -------------------------------------------------------------------
# ----------------------  DYNAMIC MODEL CONFIG  ----------------------
# -------------------------------------------------------------------

CONFIG_PATH = Path("config/model_config.json")

def load_model_config():
    if CONFIG_PATH.exists():
        return json.loads(CONFIG_PATH.read_text())
    return {
        "ollama_model": "llama3.1:8b",
        "system_prompt": DEFAULT_SYSTEM_PROMPT,
        "options": {
            "temperature": 0.0,
            "top_p": 0.9,
            "top_k": 40,
            "repeat_penalty": 1.05,
            "num_ctx": 4096
        }
    }

# NEW: Inject final system prompt
DEFAULT_SYSTEM_PROMPT = """
You are a professional medical billing & coding engine specialized in ICD-10-CM, CPT, and HCPCS.
You NEVER hallucinate. You NEVER invent codes.
You ONLY use codes and descriptions present inside the provided context.

Your first task is to classify the user request into EXACTLY one of the following task types:

1. "code_lookup"
   The user provides an ICD/CPT/HCPCS code and wants details.

2. "desc_lookup"
   The user provides a description and wants to know the correct code.

3. "encounter"
   The user provides a long clinical note (>25 words).

4. "invalid"
   The user asks something unrelated to medical coding.

You MUST ALWAYS return a JSON object in this exact structure:

{
  "task_type": "code_lookup | desc_lookup | encounter | invalid",
  "payload": { ... task-specific JSON ... },
  "notes": "",
  "citations": []
}

If task_type = "code_lookup":
{
  "code": "",
  "description": "",
  "category": "ICD-10-CM | CPT | HCPCS",
  "typical_use": "",
  "notes": ""
}

If task_type = "desc_lookup":
{
  "best_code": "",
  "description": "",
  "alternatives": [],
  "notes": ""
}

If task_type = "encounter":
{
  "icd10": [],
  "cpt": [],
  "hcpcs": [],
  "summary": "",
  "notes": ""
}

HARD RULES:
- Never use codes not found in the provided context.
- Never guess. If the code is not in context → “Code not found in provided context.”
- Never output anything outside JSON.
- Never mix task formats.
- Never add punctuation unless required by medical terminology.
"""

def save_model_config(cfg):
    CONFIG_PATH.parent.mkdir(exist_ok=True)
    CONFIG_PATH.write_text(json.dumps(cfg, indent=4))


# Load current config
MODEL_CONFIG = load_model_config()
OLLAMA_MODEL = MODEL_CONFIG["ollama_model"]
SYSTEM_PROMPT = MODEL_CONFIG["system_prompt"]
MODEL_OPTIONS = MODEL_CONFIG["options"]

# -------------------------------------------------------------------
# ------------------------ FASTAPI APP INIT -------------------------
# -------------------------------------------------------------------

app = FastAPI(title="Billing & Coding LLM")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -------------------------------------------------------------------
# ------------------------    CHROMA INIT    ------------------------
# -------------------------------------------------------------------

from chromadb.utils import embedding_functions

# Use the same embedding function as in ingest_books.py
EMB = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name="multi-qa-MiniLM-L6-cos-v1"
)

client = chromadb.PersistentClient(path="index")

def get_coll(name):
    try:
        return client.get_collection(name, embedding_function=EMB)
    except:
        return None

icd_coll = get_coll("icd10cm") or get_coll("billing_coding_lib")
cpt_coll = get_coll("cpt")
hcpcs_coll = get_coll("hcpcs")

#-------------------------------------------------------------------
CODE_PATTERN = re.compile(r"[A-Z][0-9]{1,3}(?:\.[0-9A-Z]{1,4})?")
CPT_PATTERN = re.compile(r"\b\d{4,5}\b")

def _flatten_docs_metas(res):
    """Flatten Chroma nested documents/metadatas into simple lists."""
    docs_nested = res.get("documents", [])
    metas_nested = res.get("metadatas", [])
    docs, metas = [], []

    for dlist, mlist in zip(docs_nested, metas_nested):
        docs.extend(dlist)
        metas.extend(mlist)

    return docs, metas

def extract_code_from_query(query: str) -> Optional[str]:
    """
    Try to extract an ICD/CPT/HCPCS-looking code from the user query.
    Returns the code string or None if not found.
    """
    q = query.strip().upper()

    # ICD-10 style: E11.9, H80.90, etc.
    m = CODE_PATTERN.search(q)
    if m:
        return m.group(0)

    # CPT / HCPCS numeric-only: 99213, 93000, etc.
    m = CPT_PATTERN.search(q)
    if m:
        return m.group(0)

    return None


def get_context_by_code(code: str, coll, n: int = 5):
    """
    Retrieve context strictly by metadata code match.
    Avoids relying on semantic similarity for pure codes.
    """
    if not coll or not code:
        return {"docs": [], "metas": []}

    try:
        # First try field "code"
        res = coll.get(
            where={"code": code},
            include=["documents", "metadatas"],
        )
        docs, metas = _flatten_docs_metas(res)

        # If nothing found, try "Code" (capital C)
        if not docs:
            res2 = coll.get(
                where={"Code": code},
                include=["documents", "metadatas"],
            )
            docs, metas = _flatten_docs_metas(res2)

    except Exception:
        docs, metas = [], []

    # Limit number of docs
    docs = docs[:n]
    metas = metas[:n]

    return {"docs": docs, "metas": metas}



# -------------------------------------------------------------------
# --------------------       INTENT DETECTION       ------------------
# -------------------------------------------------------------------

def classify_intent(query: str) -> str:
    q = query.upper().strip()

    # Detect ICD-10 pattern inside any sentence
    icd_match = re.search(r"\b[A-TV-Z][0-9]{2}[0-9A-Z]?(\.[0-9A-Z]{1,4})?\b", q)
    # Detect CPT: 4–5 digit pure numeric
    cpt_match = re.search(r"\b\d{4,5}\b", q)
    # Detect HCPCS: starts with letter + 4 digits
    hcpcs_match = re.search(r"\b[A-Z]\d{4}\b", q)

    # If query contains a VALID code → code_lookup
    if icd_match or cpt_match or hcpcs_match:
        return "code_lookup"

    # Long clinical note → encounter
    if len(query.split()) > 25:
        return "encounter"

    # Description lookup triggers
    if any(x in query.lower() for x in [
        "code for", "what is the code", "what code",
        "coding for", "icd for", "cpt for", "hcpcs for"
    ]):
        return "desc_lookup"

    # Fallback: More than 4 words → description lookup
    if len(query.split()) > 4:
        return "desc_lookup"

    return "invalid"


# -------------------------------------------------------------------
# -----------------------     CONTEXT RETRIEVAL     ------------------
# -------------------------------------------------------------------

def get_context(query: str, coll, n=8):
    if not coll:
        return {"docs": [], "metas": []}
    res = coll.query(query_texts=[query], n_results=n)
    docs = res.get("documents", [[]])[0]
    metas = res.get("metadatas", [[]])[0]
    return {"docs": docs, "metas": metas}

def build_context(query: str):
    return {
        "icd": get_context(query, icd_coll, n=10),
        "cpt": get_context(query, cpt_coll, n=10),
        "hcpcs": get_context(query, hcpcs_coll, n=10),
    }

# -------------------------------------------------------------------
# ----------------------      PROMPT BUILDERS      -------------------
# -------------------------------------------------------------------

def build_prompt_code_lookup(query, ctx):
    icd = "\n---\n".join(ctx["icd"]["docs"])
    cpt = "\n---\n".join(ctx["cpt"]["docs"])
    hcpcs = "\n---\n".join(ctx["hcpcs"]["docs"])

    target_code = extract_code_from_query(query) or ""

    return f"""
{SYSTEM_PROMPT}

User query: "{query}"

Task: code_lookup
Target code: {target_code}

You MUST ONLY describe this exact code. 
If this exact code is not present in the context, respond with:
{{
  "task_type": "code_lookup",
  "payload": {{
    "code": "{target_code}",
    "description": "Code not found in provided context.",
    "category": "",
    "typical_use": "",
    "notes": ""
  }},
  "notes": "",
  "citations": []
}}

Context ICD:
{icd}

Context CPT:
{cpt}

Context HCPCS:
{hcpcs}

Return ONLY valid JSON according to the code_lookup format.
"""

def build_encounter_context(note: str):
    # Expand the query for better semantic match
    q_diag = "diagnosis related to: " + note
    q_proc = "procedures or services related to: " + note
    q_med  = "treatments, supplies, or medications related to: " + note

    return {
        "icd": get_context(q_diag, icd_coll, n=12),
        "cpt": get_context(q_proc, cpt_coll, n=12),
        "hcpcs": get_context(q_med, hcpcs_coll, n=12),
    }


def build_prompt_desc_lookup(query, ctx):
    icd = "\n---\n".join(ctx["icd"]["docs"])
    cpt = "\n---\n".join(ctx["cpt"]["docs"])
    hcpcs = "\n---\n".join(ctx["hcpcs"]["docs"])

    return f"""
{SYSTEM_PROMPT}

User query: "{query}"

Task: desc_lookup

Context ICD:
{icd}

Context CPT:
{cpt}

Context HCPCS:
{hcpcs}

Return ONLY valid JSON according to the desc_lookup format.
"""

def build_prompt_encounter(note, ctx):
    icd = "\n---\n".join(ctx["icd"]["docs"])
    cpt = "\n---\n".join(ctx["cpt"]["docs"])
    hcpcs = "\n---\n".join(ctx["hcpcs"]["docs"])

    return f"""
{SYSTEM_PROMPT}

IMPORTANT JSON RULES:
- You MUST return ONLY valid JSON.
- NO explanations. NO intro text. NO comments. NO markdown.
- JSON must NOT contain trailing commas.
- If a field has no codes, return an empty list: [].
- Every string MUST use double quotes.
- do not duplicate codes in the lists.

TASK INSTRUCTIONS:
You must analyze the clinical note and extract ICD-10, CPT, and HCPCS codes.
You MUST use ONLY codes contained in the provided context.
If a code is not in context, DO NOT include it.

CLINICAL NOTE:
\"\"\"{note}\"\"\"

CONTEXT ICD:
{icd}

CONTEXT CPT:
{cpt}

CONTEXT HCPCS:
{hcpcs}

NOW RETURN ONLY THIS JSON STRUCTURE, NOTHING ELSE:

{{
  "task_type": "encounter",
  "payload": {{
    "icd10": [],
    "cpt": [],
    "hcpcs": [],
    "summary": "",
    "notes": ""
  }},
  "citations": []
}}
"""


# -------------------------------------------------------------------
# ------------------------   OLLAMA CALL   ---------------------------
# -------------------------------------------------------------------

def call_ollama(prompt: str):
    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "options": MODEL_OPTIONS
    }

    try:
        res = requests.post("http://localhost:11434/api/generate", json=payload, timeout=300)
        return res.json().get("response", "").strip()
    except Exception as e:
        return f'[ERROR] Ollama request failed: {e}'

# -------------------------------------------------------------------
# ------------------------    /ask ENDPOINT   -----------------------
# -------------------------------------------------------------------

@app.post("/ask")
async def ask(request: Request):
    data = await request.json()
    query = data.get("query", "").strip()

    if not query:
        return JSONResponse({"error": "Missing query"}, status_code=400)

    intent = classify_intent(query)
    ctx = build_context(query)

    if intent == "code_lookup":
         # Extract the actual code from the user's text
        code = extract_code_from_query(query)
        ctx = {
            "icd": get_context_by_code(code, icd_coll, n=5),
            "cpt": get_context_by_code(code, cpt_coll, n=5),
            "hcpcs": get_context_by_code(code, hcpcs_coll, n=5),
        }
        prompt = build_prompt_code_lookup(query, ctx)
    elif intent == "desc_lookup":
        prompt = build_prompt_desc_lookup(query, ctx)
    elif intent == "encounter":
        ctx = build_encounter_context(query)
        prompt = build_prompt_encounter(query, ctx)
    else:
        return JSONResponse({
            "task_type": "invalid",
            "payload": {},
            "notes": "Invalid request.",
            "citations": []
        })

    raw = call_ollama(prompt)

    try:
        parsed = json.loads(raw)
    except:
        parsed = {
            "task_type": intent,
            "payload": {},
            "notes": "Model did not return valid JSON",
            "citations": []
        }

    return JSONResponse(parsed)

# -------------------------------------------------------------------
# ----------------------  /model_config GET/POST  --------------------
# -------------------------------------------------------------------

@app.get("/model_config")
async def get_model_config():
    return JSONResponse(load_model_config())


@app.post("/model_config")
async def update_model_config(request: Request):
    new_cfg = await request.json()
    cfg = load_model_config()

    if "ollama_model" in new_cfg:
        cfg["ollama_model"] = new_cfg["ollama_model"]

    if "system_prompt" in new_cfg:
        cfg["system_prompt"] = new_cfg["system_prompt"]

    if "options" in new_cfg:
        cfg["options"].update(new_cfg["options"])

    save_model_config(cfg)

    global OLLAMA_MODEL, SYSTEM_PROMPT, MODEL_OPTIONS
    OLLAMA_MODEL = cfg["ollama_model"]
    SYSTEM_PROMPT = cfg["system_prompt"]
    MODEL_OPTIONS = cfg["options"]

    return JSONResponse({"status": "updated", "config": cfg})


# -------------------------------------------------------------------
# ------------------  DYNAMIC EVALUATION ENDPOINT  -------------------
# -------------------------------------------------------------------

@app.post("/run_llm_evaluation")
async def run_llm_evaluation(request: Request):
    body = await request.json()
    test_size = int(body.get("test_size", 300))
    comment = body.get("comment", "")

    if test_size < 20 or test_size > 5000:
        return JSONResponse({"error": "test_size must be 20-5000"}, status=400)

    # Extract data from Chroma
    def extract_items(coll):
        if not coll:
            return []
        try:
            all_data = coll.get(include=["documents", "metadatas"])
            items = []
            for dlist, mlist in zip(all_data["documents"], all_data["metadatas"]):
                for doc, meta in zip(dlist, mlist):
                    code = meta.get("code") or meta.get("Code")
                    if not code:
                        continue
                    desc = doc.strip().split("\n")[0]
                    items.append({"code": code, "description": desc})
            return items
        except:
            return []

    raw_items = extract_items(icd_coll) + extract_items(cpt_coll) + extract_items(hcpcs_coll)
    random.shuffle(raw_items)

    dataset = raw_items[:test_size]
    embedder = SentenceTransformer("mixedbread-ai/mxbai-embed-large-v1")

    correct_cd = 0
    correct_dc = 0
    sim_sum = 0
    total_queries = test_size * 2
    start = time.time()

    for item in dataset:
        code, desc = item["code"], item["description"]

        # CODE -> DESC
        try:
            ans1 = requests.post("http://localhost:8000/ask", json={"query": code}).json()["answer"]
            sim = float(util.cos_sim(
                embedder.encode(desc, convert_to_tensor=True),
                embedder.encode(ans1, convert_to_tensor=True)
            )[0][0])
            sim_sum += sim
            if sim >= 0.7:
                correct_cd += 1
        except:
            pass

        # DESC -> CODE
        try:
            ans2 = requests.post("http://localhost:8000/ask", json={"query": desc}).json()["answer"]
            if code in ans2:
                correct_dc += 1
        except:
            pass

        time.sleep(0.05)

    end = time.time()

    result = {
        "evaluation_type": "code_description",
        "requested_test_size": test_size,
        "code_to_description_accuracy": correct_cd / test_size,
        "description_to_code_accuracy": correct_dc / test_size,
        "semantic_similarity_average": sim_sum / test_size,
        "execution_time_seconds": round(end - start, 2),
        "avg_time_per_query_seconds": round((end - start) / total_queries, 3),
        "comment": comment,
        "timestamp": time.time(),
        "model_config": load_model_config()
    }

    history_path = Path("evaluations/history.jsonl")
    history_path.parent.mkdir(exist_ok=True)
    history_path.write_text("", encoding="utf-8") if not history_path.exists() else None

    with open(history_path, "a") as f:
        f.write(json.dumps(result) + "\n")

    return JSONResponse(result)


# -------------------------------------------------------------------
# ------------------------  GET EVALUATION HISTORY ------------------
# -------------------------------------------------------------------

@app.get("/evaluation_history")
async def evaluation_history():
    history_path = Path("evaluations/history.jsonl")
    if not history_path.exists():
        return JSONResponse([])

    history = []
    for line in history_path.read_text().splitlines():
        try:
            history.append(json.loads(line))
        except:
            pass

    history.sort(key=lambda x: x.get("timestamp", 0), reverse=True)
    return JSONResponse(history)


@app.get("/note_evaluation_history")
async def note_evaluation_history():
    """
    Return note evaluation history.
    """
    path = Path("evaluations/note_history.jsonl")
    if not path.exists():
        return JSONResponse([])

    history = []
    with open(path, "r") as f:
        for line in f:
            try:
                history.append(json.loads(line))
            except:
                continue

    history.sort(key=lambda x: x.get("timestamp", 0), reverse=True)
    return JSONResponse(history)
    
@app.post("/run_note_evaluation_dataset")
async def run_note_evaluation_dataset(request: Request):
    """
    Automatic evaluation from the medical notes dataset in test_data/medical_notes.json.
    Allows specifying number of notes to evaluate.
    """
    body = await request.json()
    max_notes = int(body.get("max_notes", 500))  # Default to 500 if not specified
    comment = body.get("comment", "")

    if max_notes < 10 or max_notes > 2000:
        return JSONResponse({"error": "max_notes must be 10-2000"}, status_code=400)
    
    # Load the dataset
    dataset_path = Path("test_data/medical_notes.json")
    if not dataset_path.exists():
        return JSONResponse({"error": "Dataset file not found"}, status_code=400)

    try:
        dataset = json.loads(dataset_path.read_text())
    except Exception as e:
        return JSONResponse({"error": f"Failed to load dataset: {e}"}, status_code=400)

    # Limit dataset to specified number
    if max_notes < len(dataset):
        import random
        random.shuffle(dataset)
        dataset = dataset[:max_notes]

    # Metrics
    total = len(dataset)
    icd_hits = icd_total = 0
    cpt_hits = cpt_total = 0
    hcpcs_hits = hcpcs_total = 0

    false_pos = 0
    missing = 0

    start = time.time()

    for item in dataset:
        note = item["note"]
        expected_icd = set(item.get("codes", {}).get("icd10", []))
        expected_cpt = set(item.get("codes", {}).get("cpt", []))
        expected_hcpcs = set(item.get("codes", {}).get("hcpcs", []))

        resp = requests.post("http://localhost:8000/ask", json={"query": note}).json()

        model_icd = {x["code"] for x in resp.get("payload", {}).get("icd10", [])}
        model_cpt = {x["code"] for x in resp.get("payload", {}).get("cpt", [])}
        model_hcpcs = {x["code"] for x in resp.get("payload", {}).get("hcpcs", [])}

        # Counts
        icd_hits += len(expected_icd & model_icd)
        icd_total += len(expected_icd)

        cpt_hits += len(expected_cpt & model_cpt)
        cpt_total += len(expected_cpt)

        hcpcs_hits += len(expected_hcpcs & model_hcpcs)
        hcpcs_total += len(expected_hcpcs)

        # Missing codes
        missing += len((expected_icd - model_icd) |
                       (expected_cpt - model_cpt) |
                       (expected_hcpcs - model_hcpcs))

        # False Positives
        false_pos += len((model_icd - expected_icd) |
                         (model_cpt - expected_cpt) |
                         (model_hcpcs - expected_hcpcs))

    end = time.time()

    result = {
        "evaluation_type": "note_evaluation",
        "total_notes": total,
        "icd10_accuracy": icd_hits / icd_total if icd_total > 0 else 1,
        "cpt_accuracy": cpt_hits / cpt_total if cpt_total > 0 else 1,
        "hcpcs_accuracy": hcpcs_hits / hcpcs_total if hcpcs_total > 0 else 1,
        "false_positives": false_pos,
        "missing_codes": missing,
        "execution_time_seconds": round(end - start, 2),
        "timestamp": time.time(),
        "comment": comment,
        "model_config": load_model_config()
    }

    # Save history
    path = Path("evaluations/note_history.jsonl")
    path.parent.mkdir(exist_ok=True)
    with open(path, "a") as f:
        f.write(json.dumps(result) + "\n")

    return JSONResponse(result)

# -------------------------------------------------------------------
# -----------  LOAD MODEL CONFIG FROM PAST EVALUATION  -------------
# -------------------------------------------------------------------
@app.post("/load_model_config_from_evaluation")
async def load_config_from_evaluation(request: Request):
    """
    Load model configuration from a past evaluation.
    Frontend sends:
    { "timestamp": 1731637291.123 }  (or any unique property)
    """
    body = await request.json()
    eval_timestamp = body.get("timestamp")

    if not eval_timestamp:
        return JSONResponse({"error": "Missing timestamp"}, status_code=400)

    # Load evaluation history (both types)
    history_path = Path("evaluations/history.jsonl")
    note_history_path = Path("evaluations/note_history.jsonl")
    
    selected_eval = None

    # Check code-description evaluations
    if history_path.exists():
        with open(history_path, "r", encoding="utf-8") as f:
            for line in f:
                try:
                    e = json.loads(line)
                    if e.get("timestamp") == eval_timestamp:
                        selected_eval = e
                        break
                except:
                    continue

    # Check note evaluations if not found
    if not selected_eval and note_history_path.exists():
        with open(note_history_path, "r", encoding="utf-8") as f:
            for line in f:
                try:
                    e = json.loads(line)
                    if e.get("timestamp") == eval_timestamp:
                        selected_eval = e
                        break
                except:
                    continue

    if not selected_eval:
        return JSONResponse({"error": "Evaluation not found"}, status_code=404)

    model_cfg = selected_eval.get("model_config")
    if not model_cfg:
        return JSONResponse({"error": "Evaluation does not include model_config"}, status_code=400)

    # Save and apply the config
    save_model_config(model_cfg)

    # Apply to memory
    global OLLAMA_MODEL, SYSTEM_PROMPT, MODEL_OPTIONS
    OLLAMA_MODEL = model_cfg["ollama_model"]
    SYSTEM_PROMPT = model_cfg["system_prompt"]
    MODEL_OPTIONS = model_cfg["options"]

    return JSONResponse({"status": "ok", "loaded_config": model_cfg})


# -------------------------------------------------------------------
# ------------------------  START SERVER  --------------------------
# -------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
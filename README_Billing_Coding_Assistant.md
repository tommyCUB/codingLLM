# Billing & Coding Assistant (LLM + FastAPI + React)

This project implements a comprehensive AI-based system for automatic medical billing and coding.  
It analyzes clinical notes and generates corresponding ICD-10-CM, CPT, and HCPCS codes using a local language model (LLM) served by Ollama.

## Overview

The system integrates:

- Ollama for local large language model inference (Llama 3.1:8b/13b)
- FastAPI for backend logic and prompt orchestration
- React + Bootstrap for the frontend interface with evaluation dashboard
- ChromaDB for retrieval-augmented context (RAG) with semantic embeddings
- Dynamic model configuration and performance evaluation system
- Comprehensive evaluation framework with automated testing capabilities

## Architecture

React Frontend (Multiple Pages)
        │
        ├── ChatBox (AI Assistant)
        ├── Evaluation Dashboard
        ├── Model Configuration
        └── Performance Analytics
        │
        ▼
FastAPI Backend (serve.py)
        │
        ├── Dynamic Model Config
        ├── Evaluation Engine
        └── Performance Metrics
        │
        ▼
Ollama (local LLM)
        │
        ▼
ChromaDB (ICD-10, CPT, HCPCS embeddings)
        │
        └── Semantic Search & RAG

## Folder Structure

billingLLM/
│
├── serve.py                    # FastAPI backend with evaluation engine
├── requirements.txt            # Python dependencies
├── README_Billing_Coding_Assistant.md  # This documentation file
│
├── config/
│   └── model_config.json       # Dynamic model configuration
│
├── prompts/
│   ├── system.txt              # Base system instruction for the model
│   └── answer_schema.json      # JSON response schema
│
├── rules/
│   └── coding_rules.yaml       # Coding rules and guidelines
│
├── evaluations/
│   ├── history.jsonl           # Code-description evaluation history
│   ├── note_history.jsonl      # Medical note evaluation history
│   └── medical_notes_500.json  # Test dataset for evaluations
│
├── test_data/
│   └── medical_notes.json      # Medical notes dataset for testing
│
├── data_clean/                 # Cleaned reference datasets
│   ├── ICD-10-CM 2025.txt
│   ├── HCPCS Codes 2025.txt
│   └── icd10cm-codes-with-dot.txt
│
├── index/                      # ChromaDB persistent embeddings
│   ├── chroma.sqlite3
│   └── collection_data/
│
├── validators/
│   └── code_patterns.py        # Code validation patterns
│
├── ingest_books.py             # Script to ingest and embed reference data
│
└── billiwebapp/               # React frontend application
    ├── package.json
    ├── vite.config.js
    ├── src/
    │   ├── App.jsx            # Main application component
    │   ├── main.jsx
    │   ├── components/
    │   │   ├── ChatBox.jsx    # AI chat interface
    │   │   └── Navbar.jsx     # Navigation component
    │   └── pages/
    │       ├── EvalByNote.jsx       # Medical note evaluation page
    │       ├── EvalHistory.jsx      # Evaluation history viewer
    │       ├── EvalCompare.jsx      # Performance comparison charts
    │       ├── EvalDetails.jsx      # Detailed evaluation metrics
    │       └── ModelConfig.jsx      # Model configuration interface
    └── public/
        └── index.html

## Installation

### 1. Install Ollama

Install Ollama from https://ollama.ai/download  
Then pull the required models:

ollama pull llama3.1:8b
ollama pull mxbai-embed-large

Test the model:

ollama run llama3.1:8b "Hello"

### 2. Set up the Backend (FastAPI)

Create and activate a Python virtual environment:

python3 -m venv venv
source venv/bin/activate  # or venv\Scripts\activate on Windows

Install dependencies:

pip install -r requirements.txt

Example requirements.txt:

fastapi
uvicorn
requests
chromadb
sentence-transformers
pyyaml
pathlib

### 3. Initialize the ChromaDB Index

Ingest the medical coding datasets:

python ingest_books.py

This will create embeddings for ICD-10-CM, CPT, and HCPCS codes in the index/ directory.

### 4. Run the Backend

uvicorn serve:app --host 0.0.0.0 --port 8000 --reload

Or simply run:

python serve.py

Verify the server is running:
INFO:     Uvicorn running on http://localhost:8000

### 5. Set up the Frontend (React + Vite)

Move to the frontend directory:

cd billiwebapp
npm install

Run the development server:

npm run dev

The terminal should display:
VITE v5.3 ready in 300ms
Local: http://localhost:5173/

## Core API Endpoints

### Chat Interface

POST /ask

Request:

{
  "query": "76-year-old female with obesity, hypertension, and diabetes, here for annual wellness visit."
}

Response Example:

{
  "task_type": "encounter",
  "payload": {
    "icd10": [
      {"code": "I10", "description": "Essential hypertension"},
      {"code": "E11.9", "description": "Type 2 diabetes mellitus without complications"},
      {"code": "E66.9", "description": "Obesity, unspecified"}
    ],
    "cpt": [
      {"code": "G0439", "description": "Annual wellness visit, subsequent"}
    ],
    "hcpcs": [],
    "summary": "Annual wellness visit for a female with hypertension, diabetes, and obesity"
  },
  "notes": "",
  "citations": []
}

### Model Configuration

GET /model_config

Returns the current model configuration including model name, system prompt, and generation options.

POST /model_config

Updates model configuration dynamically:

{
  "ollama_model": "llama3.1:13b",
  "options": {
    "temperature": 0.0,
    "top_p": 0.9,
    "num_ctx": 8192
  }
}

### Evaluation System

POST /run_llm_evaluation

Runs code-description evaluation with configurable test size:

{
  "test_size": 500,
  "comment": "Testing new model configuration"
}

POST /run_note_evaluation_dataset

Evaluates medical note processing:

{
  "max_notes": 1000,
  "comment": "Full dataset evaluation"
}

GET /evaluation_history

Returns evaluation history for code-description tests.

GET /note_evaluation_history

Returns evaluation history for medical note tests.

POST /load_model_config_from_evaluation

Loads model configuration from a previous evaluation:

{
  "timestamp": 1731637291.123
}

## Frontend Features

### Chat Interface
- Intelligent task classification (code lookup, description lookup, clinical encounters)
- Real-time conversation with medical coding AI
- JSON response parsing with structured code display
- Copy-to-clipboard functionality for responses
- Professional responsive layout with Bootstrap styling

### Evaluation Dashboard
- Code-description evaluation with semantic similarity metrics
- Medical note evaluation with accuracy tracking
- Configurable test sizes and datasets
- Real-time progress monitoring
- Comprehensive performance analytics

### Performance Analytics
- Historical evaluation tracking
- Interactive charts and comparisons
- Model performance trending
- Execution time analysis
- False positive and missing code tracking

### Model Configuration
- Dynamic model switching (8b/13b variants)
- Real-time parameter adjustment
- System prompt customization
- Generation option fine-tuning
- Configuration loading from past evaluations

## Evaluation System

The system includes a comprehensive evaluation framework for measuring model performance:

### Code-Description Evaluation
- Tests bidirectional accuracy: code to description and description to code
- Semantic similarity measurement using cosine similarity
- Configurable test sizes (20-5000 samples)
- Automated accuracy calculation with 70% similarity threshold

### Medical Note Evaluation  
- Processes clinical notes from standardized datasets
- Measures ICD-10, CPT, and HCPCS code accuracy separately
- Tracks false positives and missing codes
- Supports 10-2000 note evaluations

### Performance Metrics
- Code-to-description accuracy
- Description-to-code accuracy
- Semantic similarity average
- Execution time tracking
- Model configuration correlation

### Evaluation History
- Persistent storage of all evaluation results
- Historical trending and comparison
- Model configuration tracking per evaluation
- Timestamped results with performance analytics

## Common Issues

| Problem | Cause | Solution |
|----------|--------|----------|
| No response from chat | Ollama timeout or cold start | Increase timeout and retry count in serve.py |
| JSON parsing errors | Model output not strictly JSON | Handled automatically by backend with fallback |
| Model slow to load | Ollama not warmed up | Run a dummy query to preload the model |
| Bootstrap not applied | Missing import | Ensure Bootstrap CSS is imported in main.jsx |
| Empty evaluation results | ChromaDB index not built | Run ingest_books.py to build embeddings |
| Embedding dimension mismatch | Inconsistent embedding models | Ensure same model used for ingestion and serving |
| CORS errors | Frontend/backend port mismatch | Verify CORS middleware allows frontend origin |

## Extending the System

| Feature | Description |
|----------|-------------|
| Advanced evaluation metrics | Add precision, recall, and F1-score calculations |
| Custom datasets | Import and evaluate against clinic-specific coding datasets |
| Multi-model comparison | Compare performance across different LLM models |
| Automated model tuning | Optimize model parameters based on evaluation results |
| Export functionality | Export evaluation results to CSV or PDF reports |
| Real-time monitoring | Live dashboard for ongoing evaluation tracking |
| Code validation | Integrate with official code validation APIs |
| Audit logging | Comprehensive logging for compliance and debugging |
| Authentication system | User management and access control |
| API rate limiting | Prevent abuse and manage resource usage |

## Example Workflow

1. Start Ollama service:
   ollama serve

2. Run FastAPI backend:
   python serve.py

3. Run React frontend:
   cd billiwebapp
   npm run dev

4. Open your browser at:
   http://localhost:5173

5. Use the system:
   - Chat with AI for code lookups and clinical note analysis
   - Configure model parameters in the Model Config page
   - Run evaluations to measure performance
   - View historical analytics and comparisons
   - Export results for reporting and analysis

## Performance Benchmarks

Typical performance on desktop hardware:

### Code-Description Evaluations
- 100 tests: ~3-5 minutes
- 500 tests: ~15-20 minutes  
- 1000 tests: ~30-35 minutes

### Medical Note Evaluations
- 100 notes: ~6-8 minutes
- 500 notes: ~30-45 minutes
- 1000 notes: ~65-90 minutes
- 2000 notes: ~2.4-2.7 hours

Performance varies based on model size, hardware specifications, and note complexity.

## License

MIT License.  
You are free to modify and use this project for research, development, or internal clinical workflow purposes.

## Credits

Developed using:
- FastAPI for backend API and evaluation engine
- React + Vite for modern frontend development  
- Bootstrap for responsive UI components
- Ollama for local LLM inference (Llama 3.1)
- ChromaDB for vector embeddings and semantic search
- Sentence Transformers for embedding generation
- Recharts for performance visualization
- React Bootstrap for component integration

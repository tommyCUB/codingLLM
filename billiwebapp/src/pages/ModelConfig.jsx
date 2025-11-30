import { useEffect, useState } from "react";

export default function ModelConfig() {
  const [config, setConfig] = useState(null);
  const [saving, setSaving] = useState(false);

  const FIELD_INFO = {
    "ollama_model":
      "Name of the Ollama model to load (e.g., llama3.1:8b). Larger models offer higher accuracy but require more RAM and are slower.",
    "system_prompt":
      "Base instructions the model must follow. A strict system prompt reduces hallucinations and increases medical coding reliability.",
    "options.temperature":
      "Controls randomness. 0.0 = highest precision. Recommeded for ICD/CPT coding.",
    "options.top_p":
      "Top-p sampling. Recommended range 0.8–1.0. Controls vocabulary truncation.",
    "options.top_k":
      "How many next-token candidates are allowed. 20–50 reduces hallucinations.",
    "options.repeat_penalty":
      "Discourages repetition. Recommended 1.0–1.2.",
    "options.num_ctx":
      "Context window (token buffer). 2048–4096 recommended for 8B models.",
  };

  useEffect(() => {
    fetch("http://localhost:8000/model_config")
      .then((res) => res.json())
      .then((data) => setConfig(data));
  }, []);

  function updateField(path, value) {
    const next = { ...config };
    let obj = next;

    const parts = path.split(".");
    while (parts.length > 1) obj = obj[parts.shift()];
    obj[parts[0]] = value;

    setConfig(next);
  }

  function InfoIcon({ text }) {
    return (
      <span className="info-wrapper" style={{ marginLeft: 6, position: "relative" }}>
        <span
          style={{
            display: "inline-block",
            width: 16,
            height: 16,
            borderRadius: "50%",
            backgroundColor: "#475569",
            color: "white",
            textAlign: "center",
            fontSize: 11,
            lineHeight: "16px",
            cursor: "pointer",
            fontWeight: "bold",
          }}
        >
          ?
        </span>

        <span className="tooltip">{text}</span>

        <style>{`
          .info-wrapper .tooltip {
            visibility: hidden;
            opacity: 0;
            position: absolute;
            left: 26px;
            top: -4px;
            background: #1e293b;
            color: white;
            padding: 8px 12px;
            border-radius: 6px;
            width: 240px;
            white-space: pre-wrap;
            z-index: 10000;
            transition: opacity .2s;
            box-shadow: 0 2px 6px rgba(0,0,0,0.25);
          }
          .info-wrapper:hover .tooltip {
            visibility: visible;
            opacity: 1;
          }
        `}</style>
      </span>
    );
  }

  async function saveConfig() {
    setSaving(true);

    await fetch("http://localhost:8000/model_config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });

    setSaving(false);
    alert("Configuration saved!");
  }

  if (!config) return <p>Loading configuration...</p>;

  return (
    <div
      style={{
        padding: "20px",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "30px",
      }}
    >
      {/* LEFT COLUMN ------------------------------------------------------ */}
      <div>
        <h2 style={{ marginBottom: "10px" }}>Model Configuration</h2>

        {/* MODEL NAME */}
        <div style={{ marginBottom: "15px" }}>
          <label style={{ fontWeight: "500" }}>
            Ollama Model
            <InfoIcon text={FIELD_INFO["ollama_model"]} />
          </label>
          <input
            value={config.ollama_model}
            onChange={(e) => updateField("ollama_model", e.target.value)}
            style={{
              width: "100%",
              padding: "8px",
              marginTop: "6px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
            }}
          />
        </div>

        {/* OPTIONS */}
        <h3 style={{ marginTop: "25px", marginBottom: "10px" }}>Model Options</h3>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "15px",
          }}
        >
          {Object.entries(config.options).map(([key, value]) => (
            <div key={key}>
              <label style={{ fontWeight: "500" }}>
                {key}
                <InfoIcon text={FIELD_INFO[`options.${key}`]} />
              </label>
              <input
                type="number"
                step="0.01"
                value={value}
                onChange={(e) => updateField(`options.${key}`, Number(e.target.value))}
                style={{
                  width: "100%",
                  padding: "8px",
                  marginTop: "6px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                }}
              />
            </div>
          ))}
        </div>

        {/* SAVE BUTTON */}
        <button
          onClick={saveConfig}
          style={{
            marginTop: "30px",
            padding: "10px 25px",
            backgroundColor: "#2563eb",
            color: "white",
            borderRadius: "8px",
            border: "none",
            cursor: "pointer",
          }}
        >
          {saving ? "Saving..." : "Save Configuration"}
        </button>
      </div>

      {/* RIGHT COLUMN: SYSTEM PROMPT PANEL -------------------------------- */}
      <div
        style={{
          border: "1px solid #cbd5e1",
          borderRadius: "10px",
          padding: "15px",
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <label style={{ fontWeight: "600" }}>
          System Prompt
          <InfoIcon text={FIELD_INFO["system_prompt"]} />
        </label>

        <textarea
          value={config.system_prompt}
          onChange={(e) => updateField("system_prompt", e.target.value)}
          style={{
            marginTop: "10px",
            width: "100%",
            height: "100%",
            minHeight: "400px",
            resize: "vertical",
            padding: "10px",
            fontSize: "14px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            fontFamily: "monospace",
            background: "#f8fafc",
          }}
        />
      </div>
    </div>
  );
}

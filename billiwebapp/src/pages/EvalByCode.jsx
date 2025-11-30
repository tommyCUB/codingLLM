import { useState } from "react";
import ClipLoader from "react-spinners/ClipLoader";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid,
  PieChart, Pie, Cell, ResponsiveContainer
} from "recharts";

export default function EvalByCode() {
  const [testSize, setTestSize] = useState(300);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);

  async function runEvaluation() {
    setLoading(true);
    setResults(null);

    const res = await fetch("http://localhost:8000/run_llm_evaluation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        test_size: testSize,
        comment: comment
      }),
    });

    const data = await res.json();
    setResults(data);
    setLoading(false);

    // scroll to results
    setTimeout(() => window.scrollTo({ top: 500, behavior: "smooth" }), 300);
  }

  const COLORS = ["#1e3a8a", "#2563eb", "#3b82f6", "#60a5fa"];

  return (
    <div style={{ padding: "20px" }}>
      <h2>Evaluation by Code</h2>

      {/* Inputs */}
      <div style={{ marginTop: "20px", marginBottom: "20px" }}>
        <label>Number of codes to test:</label>
        <input
          type="number"
          value={testSize}
          onChange={(e) => setTestSize(e.target.value)}
          style={{ marginLeft: "10px", padding: "6px" }}
        />

        <br />

        <label style={{ marginTop: "15px", display: "block" }}>
          Comment (version notes):
        </label>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Explain what changed in the model..."
          style={{
            width: "400px",
            height: "90px",
            padding: "8px",
            marginTop: "5px",
            borderRadius: "6px",
            border: "1px solid #ccc",
          }}
        />

        <br />

        <button
          onClick={runEvaluation}
          style={{
            marginTop: "20px",
            padding: "10px 20px",
            backgroundColor: "#2563eb",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
          }}
        >
          Run Evaluation
        </button>
      </div>

      {/* Loading Spinner */}
      {loading && (
        <div style={{ marginTop: "50px", textAlign: "center" }}>
          <ClipLoader color="#2563eb" size={80} />
          <p>Running evaluation, please wait…</p>
        </div>
      )}

      {/* Results Section */}
      {results && (
        <>
          <h3 style={{ marginTop: "30px" }}>Evaluation Results</h3>

          {/* KPIs in cards */}
          <KPIGrid results={results} />

          {/* Charts */}
          <AccuracyChart results={results} COLORS={COLORS} />
          <QueryPie results={results} COLORS={COLORS} />
        </>
      )}
    </div>
  );
}

function KPIGrid({ results }) {
  const items = [
    ["Accuracy Code → Description", results.code_to_description_accuracy],
    ["Accuracy Description → Code", results.description_to_code_accuracy],
    ["Semantic Similarity Avg", results.semantic_similarity_average],
    ["Execution Time (s)", results.execution_time_seconds],
    ["Avg Latency (s)", results.avg_time_per_query_seconds],
  ];

  return (
    <div style={{ display: "flex", gap: "20px", marginTop: "20px" }}>
      {items.map(([title, val]) => (
        <KPICard key={title} title={title} value={val} />
      ))}
    </div>
  );
}

function KPICard({ title, value }) {
  return (
    <div
      style={{
        flex: 1,
        background: "#f8fafc",
        padding: "15px",
        borderRadius: "10px",
        boxShadow: "0 2px 5px rgba(0,0,0,0.1)",
      }}
    >
      <h4>{title}</h4>
      <p style={{ fontSize: "26px", marginTop: "10px", fontWeight: "bold" }}>
        {typeof value === "number" ? value.toFixed(3) : value}
      </p>
    </div>
  );
}

function AccuracyChart({ results, COLORS }) {
  return (
    <div style={{ marginTop: "50px", height: "300px" }}>
      <h3>Accuracy Comparison</h3>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart
          data={[
            { name: "Code → Description", value: results.code_to_description_accuracy },
            { name: "Description → Code", value: results.description_to_code_accuracy },
          ]}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="name" />
          <YAxis domain={[0, 1]} />
          <Tooltip />
          <Legend />
          <Bar dataKey="value" fill="#2563eb" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function QueryPie({ results, COLORS }) {
  return (
    <div style={{ marginTop: "50px", height: "300px" }}>
      <h3>Query Distribution</h3>
      <ResponsiveContainer width="100%" height={300}>
        <PieChart>
          <Pie
            data={[
              { name: "Code → Description", value: results.requested_test_size },
              { name: "Description → Code", value: results.requested_test_size },
            ]}
            cx="50%"
            cy="50%"
            outerRadius={120}
            fill="#8884d8"
            dataKey="value"
            label
          >
            <Cell fill={COLORS[0]} />
            <Cell fill={COLORS[2]} />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

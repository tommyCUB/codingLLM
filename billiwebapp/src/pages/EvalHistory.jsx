import { useState, useEffect } from "react";
import { Card, Table, Badge, Button, Spinner, Alert } from "react-bootstrap";

export default function EvalHistory() {
  const [codeHistory, setCodeHistory] = useState([]);
  const [noteHistory, setNoteHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    setLoading(true);
    setError(null);

    try {
      const codeResponse = await fetch("http://localhost:8000/evaluation_history");
      const codeData = await codeResponse.json();

      const noteResponse = await fetch("http://localhost:8000/note_evaluation_history");
      const noteData = await noteResponse.json();

      setCodeHistory(codeData);
      setNoteHistory(noteData);
    } catch (err) {
      console.error("Error loading history:", err);
      setError(`Error loading history: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadModelConfig = async (timestamp) => {
    try {
      const response = await fetch("http://localhost:8000/load_model_config_from_evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timestamp }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      alert("Model configuration loaded successfully");
    } catch (err) {
      alert(`Error loading config: ${err.message}`);
    }
  };

  const formatDate = (timestamp) => {
    return new Date(timestamp * 1000).toLocaleString();
  };

  const formatPercentage = (value) => {
    return `${(value * 100).toFixed(1)}%`;
  };

  if (loading) {
    return (
      <div className="text-center mt-4">
        <Spinner animation="border" />
        <p className="mt-2 text-muted">Loading history...</p>
      </div>
    );
  }

  if (error) {
    return <Alert variant="danger" className="m-3">{error}</Alert>;
  }

  return (
    <div className="p-3">
      <h4 className="mb-3">Evaluation History</h4>
      
      <Card className="mb-3 border-0 shadow-sm">
        <Card.Header className="bg-light py-2">
          <h6 className="mb-0">Code-Description Evaluations</h6>
        </Card.Header>
        <Card.Body className="p-0">
          {codeHistory.length === 0 ? (
            <div className="p-3 text-muted">No code-description evaluations found.</div>
          ) : (
            <Table responsive hover size="sm" className="mb-0">
              <thead className="table-light">
                <tr>
                  <th className="py-2">Date</th>
                  <th className="py-2">Size</th>
                  <th className="py-2">Code→Desc</th>
                  <th className="py-2">Desc→Code</th>
                  <th className="py-2">Similarity</th>
                  <th className="py-2">Time</th>
                  <th className="py-2">Model</th>
                  <th className="py-2">Comment</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {codeHistory.map((eval_, idx) => (
                  <tr key={idx}>
                    <td className="py-2 small">{formatDate(eval_.timestamp)}</td>
                    <td className="py-2">{eval_.requested_test_size}</td>
                    <td className="py-2">
                      <Badge bg={eval_.code_to_description_accuracy > 0.8 ? "success" : eval_.code_to_description_accuracy > 0.6 ? "warning" : "danger"}>
                        {formatPercentage(eval_.code_to_description_accuracy)}
                      </Badge>
                    </td>
                    <td className="py-2">
                      <Badge bg={eval_.description_to_code_accuracy > 0.8 ? "success" : eval_.description_to_code_accuracy > 0.6 ? "warning" : "danger"}>
                        {formatPercentage(eval_.description_to_code_accuracy)}
                      </Badge>
                    </td>
                    <td className="py-2">{formatPercentage(eval_.semantic_similarity_average)}</td>
                    <td className="py-2">{eval_.execution_time_seconds}s</td>
                    <td className="py-2 small">{eval_.model_config?.ollama_model || "N/A"}</td>
                    <td className="py-2 small" style={{ maxWidth: "100px", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {eval_.comment || "-"}
                    </td>
                    <td className="py-2">
                      <Button
                        size="sm"
                        variant="outline-primary"
                        onClick={() => loadModelConfig(eval_.timestamp)}
                        className="btn-sm"
                      >
                        Load
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>

      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-light py-2">
          <h6 className="mb-0">Medical Note Evaluations</h6>
        </Card.Header>
        <Card.Body className="p-0">
          {noteHistory.length === 0 ? (
            <div className="p-3 text-muted">No medical note evaluations found.</div>
          ) : (
            <Table responsive hover size="sm" className="mb-0">
              <thead className="table-light">
                <tr>
                  <th className="py-2">Date</th>
                  <th className="py-2">Notes</th>
                  <th className="py-2">ICD-10</th>
                  <th className="py-2">CPT</th>
                  <th className="py-2">HCPCS</th>
                  <th className="py-2">False+</th>
                  <th className="py-2">Missing</th>
                  <th className="py-2">Time</th>
                  <th className="py-2">Model</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {noteHistory.map((eval_, idx) => (
                  <tr key={idx}>
                    <td className="py-2 small">{formatDate(eval_.timestamp)}</td>
                    <td className="py-2">{eval_.total_notes}</td>
                    <td className="py-2">
                      <Badge bg={eval_.icd10_accuracy > 0.8 ? "success" : eval_.icd10_accuracy > 0.6 ? "warning" : "danger"}>
                        {formatPercentage(eval_.icd10_accuracy)}
                      </Badge>
                    </td>
                    <td className="py-2">
                      <Badge bg={eval_.cpt_accuracy > 0.8 ? "success" : eval_.cpt_accuracy > 0.6 ? "warning" : "danger"}>
                        {formatPercentage(eval_.cpt_accuracy)}
                      </Badge>
                    </td>
                    <td className="py-2">
                      <Badge bg={eval_.hcpcs_accuracy > 0.8 ? "success" : eval_.hcpcs_accuracy > 0.6 ? "warning" : "danger"}>
                        {formatPercentage(eval_.hcpcs_accuracy)}
                      </Badge>
                    </td>
                    <td className="py-2">{eval_.false_positives}</td>
                    <td className="py-2">{eval_.missing_codes}</td>
                    <td className="py-2">{eval_.execution_time_seconds}s</td>
                    <td className="py-2 small">{eval_.model_config?.ollama_model || "N/A"}</td>
                    <td className="py-2">
                      <Button
                        size="sm"
                        variant="outline-primary"
                        onClick={() => loadModelConfig(eval_.timestamp)}
                        className="btn-sm"
                      >
                        Load
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>
    </div>
  );
}

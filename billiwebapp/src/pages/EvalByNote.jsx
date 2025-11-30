import { useState } from "react";
import { Alert, Button, Card, Spinner, Row, Col, Table, Form } from "react-bootstrap";

export default function EvalByNote() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [maxNotes, setMaxNotes] = useState(500);
  const [comment, setComment] = useState("");

  const runEvaluation = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("http://localhost:8000/run_note_evaluation_dataset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          max_notes: maxNotes,
          comment: comment.trim() 
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      setResult(data);
    } catch (err) {
      console.error("Evaluation error:", err);
      setError(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const formatPercentage = (value) => {
    return `${(value * 100).toFixed(1)}%`;
  };

  const getVariant = (value) => {
    if (value > 0.8) return "success";
    if (value > 0.6) return "warning";
    return "danger";
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h4 className="mb-1">Medical Notes Evaluation</h4>
          <p className="text-muted mb-0 small">
            Evaluate model accuracy using dataset: <code>test_data/medical_notes.json</code>
          </p>
        </div>
      </div>

      <Card className="mb-3 border-0 shadow-sm">
        <Card.Header className="bg-light py-2">
          <h6 className="mb-0">Evaluation Settings</h6>
        </Card.Header>
        <Card.Body className="p-3">
          <Row>
            <Col md={4}>
              <Form.Group>
                <Form.Label className="small">Number of Notes</Form.Label>
                <Form.Control
                  type="number"
                  size="sm"
                  min="10"
                  max="2000"
                  value={maxNotes}
                  onChange={(e) => setMaxNotes(parseInt(e.target.value) || 500)}
                />
                <Form.Text className="text-muted">
                  10-2000 notes (dataset has 2000 total)
                </Form.Text>
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group>
                <Form.Label className="small">Comment (optional)</Form.Label>
                <Form.Control
                  type="text"
                  size="sm"
                  placeholder="e.g., testing new parameters..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </Form.Group>
            </Col>
            <Col md={2} className="d-flex align-items-end">
              <Button 
                onClick={runEvaluation} 
                disabled={loading}
                variant="primary"
                size="sm"
                className="w-100"
              >
                {loading ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-1" />
                    Running...
                  </>
                ) : (
                  "Run Evaluation"
                )}
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {error && (
        <Alert variant="danger" className="py-2">
          {error}
        </Alert>
      )}

      {result && (
        <Card className="border-0 shadow-sm">
          <Card.Header className="bg-light py-2">
            <h6 className="mb-0">Evaluation Results</h6>
          </Card.Header>
          <Card.Body className="p-3">
            <Row>
              <Col md={6}>
                <h6 className="text-muted mb-2">General Metrics</h6>
                <Table size="sm" className="mb-3">
                  <tbody>
                    <tr>
                      <td className="border-0 py-1"><strong>Total Notes:</strong></td>
                      <td className="border-0 py-1">{result.total_notes}</td>
                    </tr>
                    <tr>
                      <td className="border-0 py-1"><strong>Execution Time:</strong></td>
                      <td className="border-0 py-1">{result.execution_time_seconds}s</td>
                    </tr>
                    <tr>
                      <td className="border-0 py-1"><strong>Missing Codes:</strong></td>
                      <td className="border-0 py-1 text-warning">{result.missing_codes}</td>
                    </tr>
                    <tr>
                      <td className="border-0 py-1"><strong>False Positives:</strong></td>
                      <td className="border-0 py-1 text-danger">{result.false_positives}</td>
                    </tr>
                  </tbody>
                </Table>
              </Col>
              <Col md={6}>
                <h6 className="text-muted mb-2">Code Accuracy</h6>
                <Table size="sm" className="mb-3">
                  <tbody>
                    <tr>
                      <td className="border-0 py-1"><strong>ICD-10:</strong></td>
                      <td className="border-0 py-1">
                        <span className={`badge bg-${getVariant(result.icd10_accuracy)}`}>
                          {formatPercentage(result.icd10_accuracy)}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border-0 py-1"><strong>CPT:</strong></td>
                      <td className="border-0 py-1">
                        <span className={`badge bg-${getVariant(result.cpt_accuracy)}`}>
                          {formatPercentage(result.cpt_accuracy)}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border-0 py-1"><strong>HCPCS:</strong></td>
                      <td className="border-0 py-1">
                        <span className={`badge bg-${getVariant(result.hcpcs_accuracy)}`}>
                          {formatPercentage(result.hcpcs_accuracy)}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </Table>
              </Col>
            </Row>

            <div className="mt-3">
              <h6 className="text-muted mb-2">Model Configuration</h6>
              <pre className="bg-light p-2 rounded small" style={{ fontSize: "11px", maxHeight: "200px", overflow: "auto" }}>
                {JSON.stringify(result.model_config, null, 2)}
              </pre>
            </div>
          </Card.Body>
        </Card>
      )}
    </div>
  );
}

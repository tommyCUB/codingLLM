import { useEffect, useState, useRef } from "react";
import { Card, Form, Alert, Button, Row, Col, Table } from "react-bootstrap";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ResponsiveContainer
} from "recharts";

import jsPDF from "jspdf";
import html2canvas from "html2canvas";

export default function EvalCompare() {
  const [codeHistory, setCodeHistory] = useState([]);
  const [noteHistory, setNoteHistory] = useState([]);
  const [evalA, setEvalA] = useState(null);
  const [evalB, setEvalB] = useState(null);
  const [evalTypeA, setEvalTypeA] = useState("code");
  const [evalTypeB, setEvalTypeB] = useState("code");

  const pdfRef = useRef(null);

  useEffect(() => {
    const loadHistory = async () => {
      try {
        const codeResponse = await fetch("http://localhost:8000/evaluation_history");
        const codeData = await codeResponse.json();

        const noteResponse = await fetch("http://localhost:8000/note_evaluation_history");
        const noteData = await noteResponse.json();

        setCodeHistory(codeData);
        setNoteHistory(noteData);
      } catch (err) {
        console.error("Error loading history:", err);
      }
    };

    loadHistory();
  }, []);

  const selectedA = (evalTypeA === "code" ? codeHistory : noteHistory).find(
    (h) => h.timestamp === Number(evalA)
  );
  const selectedB = (evalTypeB === "code" ? codeHistory : noteHistory).find(
    (h) => h.timestamp === Number(evalB)
  );

  const generateChartData = () => {
    if (!selectedA || !selectedB) return { accuracy: [], performance: [] };

    let accuracyData = [];
    let performanceData = [];

    if (evalTypeA === "code" && evalTypeB === "code") {
      accuracyData = [
        {
          metric: "Code→Desc",
          A: selectedA.code_to_description_accuracy * 100,
          B: selectedB.code_to_description_accuracy * 100,
        },
        {
          metric: "Desc→Code",
          A: selectedA.description_to_code_accuracy * 100,
          B: selectedB.description_to_code_accuracy * 100,
        },
        {
          metric: "Similarity",
          A: selectedA.semantic_similarity_average * 100,
          B: selectedB.semantic_similarity_average * 100,
        },
      ];
      performanceData = [
        {
          metric: "Execution Time",
          A: selectedA.execution_time_seconds,
          B: selectedB.execution_time_seconds,
        },
        {
          metric: "Test Size",
          A: selectedA.requested_test_size,
          B: selectedB.requested_test_size,
        },
      ];
    } else if (evalTypeA === "note" && evalTypeB === "note") {
      accuracyData = [
        {
          metric: "ICD-10",
          A: selectedA.icd10_accuracy * 100,
          B: selectedB.icd10_accuracy * 100,
        },
        {
          metric: "CPT",
          A: selectedA.cpt_accuracy * 100,
          B: selectedB.cpt_accuracy * 100,
        },
        {
          metric: "HCPCS",
          A: selectedA.hcpcs_accuracy * 100,
          B: selectedB.hcpcs_accuracy * 100,
        },
      ];
      performanceData = [
        {
          metric: "Execution Time",
          A: selectedA.execution_time_seconds,
          B: selectedB.execution_time_seconds,
        },
        {
          metric: "Total Notes",
          A: selectedA.total_notes,
          B: selectedB.total_notes,
        },
        {
          metric: "False Positives",
          A: selectedA.false_positives,
          B: selectedB.false_positives,
        },
        {
          metric: "Missing Codes",
          A: selectedA.missing_codes,
          B: selectedB.missing_codes,
        },
      ];
    } else {
      performanceData = [
        {
          metric: "Execution Time",
          A: selectedA.execution_time_seconds,
          B: selectedB.execution_time_seconds,
        },
      ];
    }

    return { accuracy: accuracyData, performance: performanceData };
  };

  const chartData = generateChartData();

  const loadConfig = async (ts) => {
    try {
      const res = await fetch("http://localhost:8000/load_model_config_from_evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timestamp: ts }),
      });

      if (res.ok) {
        alert("Configuration loaded successfully!");
      } else {
        alert("Error loading configuration");
      }
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const exportToPDF = async () => {
    const element = pdfRef.current;
    const canvas = await html2canvas(element, { scale: 2 });
    const imgData = canvas.toDataURL("image/png");

    const pdf = new jsPDF("p", "mm", "a4");
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

    pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
    pdf.save(`eval_comparison_${Date.now()}.pdf`);
  };

  const formatDate = (timestamp) => {
    return new Date(timestamp * 1000).toLocaleString();
  };

  const formatPercentage = (value) => {
    return `${(value * 100).toFixed(1)}%`;
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="mb-0">Compare Evaluations</h4>
        {selectedA && selectedB && (
          <Button variant="outline-primary" size="sm" onClick={exportToPDF}>
            Export PDF
          </Button>
        )}
      </div>

      <Card className="mb-3 border-0 shadow-sm">
        <Card.Header className="bg-light py-2">
          <h6 className="mb-0">Select Evaluations</h6>
        </Card.Header>
        <Card.Body className="p-3">
          <Row>
            <Col md={6}>
              <h6 className="text-muted mb-2">Evaluation A</h6>
              <Form.Group className="mb-2">
                <Form.Label className="small">Type</Form.Label>
                <Form.Select
                  size="sm"
                  value={evalTypeA}
                  onChange={(e) => {
                    setEvalTypeA(e.target.value);
                    setEvalA(null);
                  }}
                >
                  <option value="code">Code-Description</option>
                  <option value="note">Medical Notes</option>
                </Form.Select>
              </Form.Group>
              <Form.Group>
                <Form.Label className="small">Evaluation</Form.Label>
                <Form.Select
                  size="sm"
                  value={evalA || ""}
                  onChange={(e) => setEvalA(e.target.value)}
                >
                  <option value="">Select evaluation</option>
                  {(evalTypeA === "code" ? codeHistory : noteHistory).map((h) => (
                    <option key={h.timestamp} value={h.timestamp}>
                      {formatDate(h.timestamp)} - {h.comment || (evalTypeA === "code" ? `${h.requested_test_size} items` : `${h.total_notes} notes`)}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>
            <Col md={6}>
              <h6 className="text-muted mb-2">Evaluation B</h6>
              <Form.Group className="mb-2">
                <Form.Label className="small">Type</Form.Label>
                <Form.Select
                  size="sm"
                  value={evalTypeB}
                  onChange={(e) => {
                    setEvalTypeB(e.target.value);
                    setEvalB(null);
                  }}
                >
                  <option value="code">Code-Description</option>
                  <option value="note">Medical Notes</option>
                </Form.Select>
              </Form.Group>
              <Form.Group>
                <Form.Label className="small">Evaluation</Form.Label>
                <Form.Select
                  size="sm"
                  value={evalB || ""}
                  onChange={(e) => setEvalB(e.target.value)}
                >
                  <option value="">Select evaluation</option>
                  {(evalTypeB === "code" ? codeHistory : noteHistory).map((h) => (
                    <option key={h.timestamp} value={h.timestamp}>
                      {formatDate(h.timestamp)} - {h.comment || (evalTypeB === "code" ? `${h.requested_test_size} items` : `${h.total_notes} notes`)}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {evalTypeA !== evalTypeB && selectedA && selectedB && (
        <Alert variant="warning" className="py-2">
          <strong>Note:</strong> Comparing different evaluation types. Only common metrics will be shown.
        </Alert>
      )}

      {selectedA && selectedB && (
        <div ref={pdfRef}>
          <Card className="mb-3 border-0 shadow-sm">
            <Card.Header className="bg-light py-2">
              <h6 className="mb-0">Comparison Summary</h6>
            </Card.Header>
            <Card.Body className="p-0">
              <Table size="sm" className="mb-0" hover>
                <thead className="table-light">
                  <tr>
                    <th className="py-2">Metric</th>
                    <th className="py-2">Evaluation A ({evalTypeA === "code" ? "Code-Desc" : "Notes"})</th>
                    <th className="py-2">Evaluation B ({evalTypeB === "code" ? "Code-Desc" : "Notes"})</th>
                    <th className="py-2">Better</th>
                  </tr>
                </thead>
                <tbody>
                  {[...chartData.accuracy, ...chartData.performance].map((item, idx) => {
                    const better = item.A > item.B ? "A" : item.B > item.A ? "B" : "Equal";
                    const isTimeMetric = item.metric.includes("Time");
                    const isCountMetric = item.metric.includes("Size") || item.metric.includes("Notes") || item.metric.includes("Positives") || item.metric.includes("Codes");
                    const isPercentage = !isTimeMetric && !isCountMetric;
                    const betterActual = isTimeMetric ? (item.A < item.B ? "A" : item.B < item.A ? "B" : "Equal") : better;
                    
                    return (
                      <tr key={idx}>
                        <td className="py-2"><strong>{item.metric}{isPercentage ? " (%)" : isTimeMetric ? " (s)" : ""}</strong></td>
                        <td className="py-2">
                          {isTimeMetric ? 
                            `${item.A.toFixed(2)}s` : 
                            isCountMetric ?
                            item.A.toLocaleString() :
                            `${item.A.toFixed(1)}%`
                          }
                        </td>
                        <td className="py-2">
                          {isTimeMetric ? 
                            `${item.B.toFixed(2)}s` : 
                            isCountMetric ?
                            item.B.toLocaleString() :
                            `${item.B.toFixed(1)}%`
                          }
                        </td>
                        <td className="py-2">
                          <span className={`badge ${betterActual === "A" ? "bg-primary" : betterActual === "B" ? "bg-success" : "bg-secondary"}`}>
                            {betterActual}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </Card.Body>
          </Card>

          {(chartData.accuracy.length > 0 || chartData.performance.length > 0) && (
            <Card className="mb-3 border-0 shadow-sm">
              <Card.Header className="bg-light py-2">
                <h6 className="mb-0">Visual Comparison</h6>
              </Card.Header>
              <Card.Body>
                {chartData.accuracy.length > 0 && (
                  <div className="mb-4">
                    <h6 className="text-muted mb-3">Accuracy Metrics (%)</h6>
                    <div style={{ height: "250px" }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData.accuracy}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="metric" />
                          <YAxis domain={[0, 100]} />
                          <Tooltip formatter={(value) => [`${value.toFixed(1)}%`, '']} />
                          <Legend />
                          <Bar dataKey="A" fill="#0d6efd" name={`Evaluation A (${evalTypeA})`} />
                          <Bar dataKey="B" fill="#198754" name={`Evaluation B (${evalTypeB})`} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
                {chartData.performance.length > 0 && (
                  <div>
                    <h6 className="text-muted mb-3">Performance & Scale Metrics</h6>
                    <div style={{ height: "250px" }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData.performance}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="metric" />
                          <YAxis />
                          <Tooltip />
                          <Legend />
                          <Bar dataKey="A" fill="#0d6efd" name={`Evaluation A (${evalTypeA})`} />
                          <Bar dataKey="B" fill="#198754" name={`Evaluation B (${evalTypeB})`} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </Card.Body>
            </Card>
          )}

          <Row>
            <Col md={6}>
              <Card className="mb-3 border-0 shadow-sm">
                <Card.Header className="bg-light py-2">
                  <h6 className="mb-0">Evaluation A Details</h6>
                </Card.Header>
                <Card.Body className="p-3">
                  <Table size="sm" className="mb-0">
                    <tbody>
                      <tr>
                        <td className="border-0 py-1"><strong>Date:</strong></td>
                        <td className="border-0 py-1 small">{formatDate(selectedA.timestamp)}</td>
                      </tr>
                      <tr>
                        <td className="border-0 py-1"><strong>Type:</strong></td>
                        <td className="border-0 py-1">{evalTypeA === "code" ? "Code-Description" : "Medical Notes"}</td>
                      </tr>
                      <tr>
                        <td className="border-0 py-1"><strong>Model:</strong></td>
                        <td className="border-0 py-1 small">{selectedA.model_config?.ollama_model || "N/A"}</td>
                      </tr>
                      {evalTypeA === "code" && (
                        <>
                          <tr>
                            <td className="border-0 py-1"><strong>Test size:</strong></td>
                            <td className="border-0 py-1">{selectedA.requested_test_size}</td>
                          </tr>
                          <tr>
                            <td className="border-0 py-1"><strong>Comment:</strong></td>
                            <td className="border-0 py-1 small">{selectedA.comment || "No comment"}</td>
                          </tr>
                        </>
                      )}
                      {evalTypeA === "note" && (
                        <tr>
                          <td className="border-0 py-1"><strong>Total notes:</strong></td>
                          <td className="border-0 py-1">{selectedA.total_notes}</td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                  <Button
                    variant="outline-primary"
                    size="sm"
                    className="mt-2"
                    onClick={() => loadConfig(selectedA.timestamp)}
                  >
                    Load Config A
                  </Button>
                </Card.Body>
              </Card>
            </Col>
            <Col md={6}>
              <Card className="mb-3 border-0 shadow-sm">
                <Card.Header className="bg-light py-2">
                  <h6 className="mb-0">Evaluation B Details</h6>
                </Card.Header>
                <Card.Body className="p-3">
                  <Table size="sm" className="mb-0">
                    <tbody>
                      <tr>
                        <td className="border-0 py-1"><strong>Date:</strong></td>
                        <td className="border-0 py-1 small">{formatDate(selectedB.timestamp)}</td>
                      </tr>
                      <tr>
                        <td className="border-0 py-1"><strong>Type:</strong></td>
                        <td className="border-0 py-1">{evalTypeB === "code" ? "Code-Description" : "Medical Notes"}</td>
                      </tr>
                      <tr>
                        <td className="border-0 py-1"><strong>Model:</strong></td>
                        <td className="border-0 py-1 small">{selectedB.model_config?.ollama_model || "N/A"}</td>
                      </tr>
                      {evalTypeB === "code" && (
                        <>
                          <tr>
                            <td className="border-0 py-1"><strong>Test size:</strong></td>
                            <td className="border-0 py-1">{selectedB.requested_test_size}</td>
                          </tr>
                          <tr>
                            <td className="border-0 py-1"><strong>Comment:</strong></td>
                            <td className="border-0 py-1 small">{selectedB.comment || "No comment"}</td>
                          </tr>
                        </>
                      )}
                      {evalTypeB === "note" && (
                        <tr>
                          <td className="border-0 py-1"><strong>Total notes:</strong></td>
                          <td className="border-0 py-1">{selectedB.total_notes}</td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                  <Button
                    variant="outline-success"
                    size="sm"
                    className="mt-2"
                    onClick={() => loadConfig(selectedB.timestamp)}
                  >
                    Load Config B
                  </Button>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </div>
      )}
    </div>
  );
}

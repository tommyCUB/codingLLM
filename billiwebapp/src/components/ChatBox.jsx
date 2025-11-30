import { useState, useRef, useEffect } from "react";
import axios from "axios";
import {
  FiUser,
  FiCpu,
  FiSend,
  FiTrash2,
  FiClock,
  FiCopy,
  FiCheck,
} from "react-icons/fi";

export default function ChatBox() {
  const [query, setQuery] = useState("");
  const [chatHistory, setChatHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const chatEndRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [query]);

  const formatTimestamp = (ts) => {
    const d = new Date(ts);
    return `${d.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })}  |  ${d.toLocaleDateString([], {
      month: "short",
      day: "numeric",
    })}`;
  };

  const extractJSONBlocks = (text) => {
    try {
      return [JSON.parse(text)];
    } catch {
      const regex = /\{[\s\S]*\}/g;
      const match = regex.exec(text);
      if (!match) return [];
      try {
        return [JSON.parse(match[0])];
      } catch {
        return [];
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    const userMessage = {
      role: "user",
      text: query,
      timestamp: Date.now(),
      pending: true,
    };

    setQuery("");
    setChatHistory((prev) => [...prev, userMessage]);
    setLoading(true);

    const startTime = performance.now();

    try {
      const res = await axios.post("http://localhost:8000/ask", {
        query: userMessage.text,
      });

      const elapsed = ((performance.now() - startTime) / 1000).toFixed(2);

      const formatted = JSON.stringify(
        {
          task_type: res.data.task_type,
          payload: res.data.payload,
          notes: res.data.notes,
          citations: res.data.citations,
        },
        null,
        2
      );

      setChatHistory((prev) =>
        prev
          .map((m) => (m === userMessage ? { ...m, pending: false } : m))
          .concat({
            role: "assistant",
            text: formatted,
            timestamp: Date.now(),
            elapsed,
          })
      );
    } catch (err) {
      setChatHistory((prev) =>
        prev
          .map((m) => (m === userMessage ? { ...m, pending: false } : m))
          .concat({
            role: "assistant",
            text: "Connection error.",
            timestamp: Date.now(),
          })
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div
      className="d-flex justify-content-center align-items-center bg-light"
      style={{ minHeight: "100vh", width: "100vw" }}
    >
      <div
        className="d-flex flex-column bg-white border rounded-4 shadow-lg"
        style={{ width: "96vw", height: "95vh", overflow: "hidden" }}
      >
        <header className="py-3 px-4 border-bottom bg-white d-flex justify-content-between align-items-center">
          <div>
            <h4 className="fw-bold mb-0">Billing & Coding Assistant</h4>
            <p className="small text-muted mb-0">
              ICD-10-CM · CPT · HCPCS Query Console
            </p>
          </div>
          <button
            className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
            onClick={() => setChatHistory([])}
          >
            <FiTrash2 size={14} /> Clear
          </button>
        </header>

        <main
          className="flex-grow-1 p-4 overflow-auto"
          style={{ backgroundColor: "#fafafa" }}
        >
          {chatHistory.length === 0 && (
            <div className="text-center text-muted mt-5">
              <em>Start by asking:</em>
              <div>“What is ICD-10-CM code E11.9?”</div>
              <div>or “Analyze this clinical note…”</div>
            </div>
          )}

          {chatHistory.map((msg, i) => {
            const isUser = msg.role === "user";

            const icon = isUser ? <FiUser size={16} /> : <FiCpu size={16} />;
            const jsonBlocks = extractJSONBlocks(msg.text);

            return (
              <div
                key={i}
                className={`d-flex ${
                  isUser ? "justify-content-end" : "justify-content-start"
                } mb-3`}
              >
                <div
                  className={`d-flex flex-column px-3 py-2 rounded-3 shadow-sm small ${
                    isUser ? "bg-primary text-white border-0" : "bg-white text-dark border"
                  }`}
                  style={{ maxWidth: "75%" }}
                >
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <span className="fw-bold">
                      {icon} {isUser ? "You" : "Assistant"}
                    </span>
                    <span className="text-muted small ms-2">
                      <FiClock size={12} className="me-1" />
                      {formatTimestamp(msg.timestamp)}
                    </span>
                  </div>

                  {/* USER MESSAGE */}
                  {isUser && (
                    <>
                      <div>{msg.text}</div>
                      {msg.pending && (
                        <div className="small text-warning mt-1">
                          Pending response...
                        </div>
                      )}
                    </>
                  )}

                  {/* ASSISTANT MESSAGE */}
                  {!isUser && jsonBlocks.length > 0 && (
                    <>
                      <div className="position-relative">
                        {(() => {
                          const block = jsonBlocks[0];
                          let display = "";

                          if (block.task_type === "code_lookup") {
                            display = block.payload?.description || "";
                          } else if (block.task_type === "desc_lookup") {
                            display = (
                              <div>
                                <div>
                                  <strong>Best Code:</strong>{" "}
                                  {block.payload?.best_code || ""}
                                </div>
                                <div>
                                  <strong>Description:</strong>{" "}
                                  {block.payload?.description || ""}
                                </div>

                                {block.payload?.alternatives?.length > 0 && (
                                  <div className="mt-2">
                                    <strong>Alternatives:</strong>
                                    <ul className="mt-1">
                                      {block.payload.alternatives.map(
                                        (code, idx) => (
                                          <li key={idx}>{code}</li>
                                        )
                                      )}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            );
                          } else if (block.task_type === "encounter") {
                            const icd10 = block.payload?.icd10 || [];
                            const cpt = block.payload?.cpt || [];
                            const hcpcs = block.payload?.hcpcs || [];

                            const renderList = (label, arr) => {
                              if (!arr || arr.length === 0) return null;
                              return (
                                <div className="mb-2">
                                  <strong>{label}:</strong>
                                  <ul className="mt-1">
                                    {arr.map((item, idx) => (
                                      <li key={idx}>{item}</li>
                                    ))}
                                  </ul>
                                </div>
                              );
                            };

                            display = (
                              <div>
                                <h6 className="fw-bold mb-2">
                                  Encounter Summary
                                </h6>

                                {block.payload?.summary && (
                                  <p className="mb-3">
                                    {block.payload.summary}
                                  </p>
                                )}

                                {renderList("ICD-10 Codes", icd10)}
                                {renderList("CPT Codes", cpt)}
                                {renderList("HCPCS Codes", hcpcs)}
                              </div>
                            );
                          }

                          return <div>{display}</div>;
                        })()}

                        <div className="d-flex justify-content-end mt-1">
                          <button
                            className="btn btn-sm btn-light border"
                            onClick={() => handleCopy(msg.text, i)}
                          >
                            {copiedIndex === i ? (
                              <FiCheck className="text-success" />
                            ) : (
                              <FiCopy />
                            )}
                          </button>
                        </div>
                      </div>

                      {msg.elapsed && (
                        <div className="text-muted small mt-2">
                          Responded in {msg.elapsed}s
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}

          <div ref={chatEndRef}></div>
        </main>

        <footer className="bg-white border-top px-4 py-3">
          <form onSubmit={handleSubmit}>
            <div className="d-flex align-items-end gap-2">
              <textarea
                ref={textareaRef}
                className="form-control border-0 bg-light flex-grow-1"
                placeholder="Type your question or paste a clinical note..."
                rows={1}
                style={{
                  resize: "none",
                  overflow: "hidden",
                  maxHeight: "200px",
                }}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                className="btn btn-outline-secondary px-3"
                type="submit"
                disabled={loading}
              >
                {loading ? (
                  <span className="spinner-border spinner-border-sm"></span>
                ) : (
                  <FiSend />
                )}
              </button>
            </div>
          </form>
        </footer>
      </div>
    </div>
  );
}

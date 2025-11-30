import { BrowserRouter, Routes, Route } from "react-router-dom";
import AppNavbar from "./components/Navbar";

import ChatBox from "./components/ChatBox";
import EvalByCode from "./pages/EvalByCode";
import EvalByNote from "./pages/EvalByNote";
import EvalHistory from "./pages/EvalHistory";
import EvalCompare from "./pages/EvalCompare";
import ModelConfig from "./pages/ModelConfig";

export default function App() {
  return (
    <BrowserRouter>
      <AppNavbar />

      <div className="container-fluid p-0">
        <Routes>
          {/* ---- MAIN CHAT ---- */}
          <Route path="/" element={<ChatBox />} />

          {/* ---- CODE EVALUATION ---- */}
          <Route path="/eval-code" element={<EvalByCode />} />

          {/* ---- NOTE EVALUATION ---- */}
          <Route path="/eval-note" element={<EvalByNote />} />

          {/* ---- EVALUATION HISTORY ---- */}
          <Route path="/eval-history" element={<EvalHistory />} />

          {/* ---- COMPARISON ---- */}
          <Route path="/eval-compare" element={<EvalCompare />} />

          {/* ---- MODEL CONFIG ---- */}
          <Route path="/model-config" element={<ModelConfig />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

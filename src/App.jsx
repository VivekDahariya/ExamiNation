import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import PaperInstructions from "./pages/PaperInstructions";
import ExamTest from "./pages/ExamTest";
import ExamResult from "./pages/ExamResult";
import UploadPaper from "./pages/UploadPaper";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route path="/upload" element={<UploadPaper />} />

        <Route
          path="/exams/:examId/papers/:paperId/instructions"
          element={<PaperInstructions />}
        />

        <Route
          path="/exams/:examId/papers/:paperId/test"
          element={<ExamTest />}
        />

        <Route
          path="/exams/:examId/result"
          element={<ExamResult />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
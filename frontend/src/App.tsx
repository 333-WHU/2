import { Navigate, Route, Routes } from "react-router-dom";

import { AdminLinkPage } from "./pages/AdminLinkPage";
import { ComparePage } from "./pages/ComparePage";
import { WebGLPage } from "./pages/WebGLPage";
import { WebGPUPage } from "./pages/WebGPUPage";


export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/compare" replace />} />
      <Route path="/compare" element={<ComparePage />} />
      <Route path="/webgpu" element={<WebGPUPage />} />
      <Route path="/webgl" element={<WebGLPage />} />
      <Route path="/admin-link" element={<AdminLinkPage />} />
    </Routes>
  );
}

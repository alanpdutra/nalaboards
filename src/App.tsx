import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import Dashboard from "@/pages/Dashboard";
import Config from "@/pages/Config";
import Home from "@/pages/Home";
import Changes from "@/pages/Changes";

export default function App() {
  return (
    <Router>
        <Routes>
            <Route element={<AppLayout />}>
                <Route path="/" element={<Home />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/changes" element={<Changes />} />
                <Route path="/config" element={<Config />} />
            </Route>
        </Routes>
    </Router>
  );
}

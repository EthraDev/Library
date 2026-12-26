import { Routes, Route, Navigate } from "react-router-dom";

import Home from "./pages/Home";
import BookDetails from "./pages/BookDetails";
import Discover from "./pages/Discover";

function App() {
    return (
        <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/book/:id" element={<BookDetails />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}

export default App;
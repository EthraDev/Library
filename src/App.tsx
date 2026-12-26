import { Routes, Route, Navigate } from "react-router-dom";

import Home from "./pages/Home";
import BookDetails from "./pages/BookDetails";
import Discover from "./pages/Discover";
import SearchResults from "./pages/SearchResults";
import AuthorDetails from "./pages/AuthorDetails";

function App() {
    return (
        <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/book/:id" element={<BookDetails />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/search" element={<SearchResults />} />
            <Route path="/author/:name" element={<AuthorDetails />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}

export default App;
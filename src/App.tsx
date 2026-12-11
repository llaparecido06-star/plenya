import { BrowserRouter, Routes, Route } from "react-router-dom";
import Landing from "./pages/Landing";

// Vitrine sem banco nem login. O app completo está na branch `main`.
const App = () => (
  <BrowserRouter>
    <Routes>
      <Route path="*" element={<Landing />} />
    </Routes>
  </BrowserRouter>
);

export default App;

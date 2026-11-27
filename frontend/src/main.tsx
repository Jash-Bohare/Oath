import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/base.css";
import "./styles/filter.css";
import "./styles/chart.css";
import "./styles/ledger.css";
import "./styles/bond.css";
import "./styles/fair.css";
import "./styles/overview.css";
import "./styles/theme.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

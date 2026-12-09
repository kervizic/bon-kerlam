import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PartagePublic } from "./partage-public";
import "../index.css";

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <PartagePublic />
    </StrictMode>,
  );

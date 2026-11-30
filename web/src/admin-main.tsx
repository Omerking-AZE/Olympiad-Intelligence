import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import AdminApp from "./AdminApp";
import "./AdminApp.css";

const root = document.getElementById("root");
if (!root) throw new Error("Admin application root was not found.");

createRoot(root).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
);

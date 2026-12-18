import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./app/App.tsx";
import { startHeyGreeting } from "./app/components/loader/heyGate";
import "./styles/index.css";

// The first-visit "Hey!" greeting: its small chunk starts downloading now, alongside hydration,
// and it is laid over the page that is already painted (or skipped; see heyGate.ts).
startHeyGreeting();

const root = document.getElementById("root");
if (!root) throw new Error("The #root element is missing from index.html.");

const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

// The production build prerenders the page into #root (scripts/prerender.mjs), so React
// hydrates that markup; the dev server serves an empty #root and renders from scratch.
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);


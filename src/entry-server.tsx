import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import App from "./app/App";
import { SITE } from "./config/site";

/** Renders the whole page to HTML for scripts/prerender.mjs (build time only). */
export function render(): string {
  return renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

export { SITE };

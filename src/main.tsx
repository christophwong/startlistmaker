import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/error-boundary";
import "./app.css";
import { setLanguage } from "./i18n";
import { preferredLanguage } from "./i18n/languages";
import { applyTheme, getTheme } from "./theme";

// Before the first render, so a dark choice doesn't flash light.
applyTheme(getTheme());

const draw = () =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );

// The language comes first too, so the page isn't drawn in English and then again. English if it can't be loaded.
void setLanguage(preferredLanguage()).then(draw, draw);

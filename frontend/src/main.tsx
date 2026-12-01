import React from "react";
import ReactDOM from "react-dom/client";
// Self-hosted UI faces. Latin subsets only: importing the full index pulls
// cyrillic/greek/vietnamese woff2 for every weight, which this app does not
// render and which inflates the build by ~10x the bytes for zero visible gain.
// The stack falls back to system fonts for any other script.
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import App from "./App";
import { AuthProvider } from "./components/auth/AuthContext";
import "./styles/index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>
);

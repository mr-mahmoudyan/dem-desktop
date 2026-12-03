import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router/dom";
import { router } from "@/app/router";
import { initTheme } from "@/app/theme";
import "@/App.css";

initTheme();

import { repos } from "@/platform";

// Dev-only: lets you try the database from the devtools console.
if (import.meta.env.DEV) {
  (window as unknown as { dem: unknown }).dem = { repos };
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
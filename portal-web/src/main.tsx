import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./wallet.css";
import "./portal-parity.css";
import "./energy-home.css";
import mobileStylesUrl from "./mobile.css?url";

// O CSS responsivo precisa ser a última folha da página. Quando importado como
// CSS comum, o extrator do Vite o reposicionava antes do tema principal e as
// regras de desktop venciam no celular.
// Selo "Preview" no portal de testes, para não confundir com a produção.
if (location.hostname.startsWith("andrade-energy-portal-preview.")) document.documentElement.dataset.ambiente = "preview";

const mobileStylesheet = document.createElement("link");
mobileStylesheet.rel = "stylesheet";
mobileStylesheet.href = mobileStylesUrl;
document.head.appendChild(mobileStylesheet);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import "./nova.css";
import "./portal-novo.css";
import "./desk.css";

import "./navigation.css";

import "./palette.css";

import "./portal-theme.css";

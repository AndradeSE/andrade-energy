/* Abre somente o atalho Estou sem luz na Home da UC confirmada. */
(function (config) {
  if (window !== window.top ||
      !/^https:\/\/(www\.)?atendimento\.cemig\.com\.br$/.test(location.origin) ||
      !location.pathname.startsWith("/portal/")) return "FORA_DO_PORTAL";
  if (typeof config.uc !== "string" || !/^\d{6,20}$/.test(config.uc)) return "UC_INVALIDA";

  const texto = document.body?.innerText ?? "";
  if (/informar falta de luz|voc[eê] deseja continuar/i.test(texto)) return "FORMULARIO_OU_REVISAO";
  if (!/servi[cç]os essenciais/i.test(texto)) return "HOME_NAO_CONFIRMADA";

  const unidades = new Set(Array.from(texto.matchAll(
    /voc[eê] est[aá] na unidade consumidora\s*(?:n[º°o.:]*)?\s*(\d(?:[\d.-]*\d)?)/gi,
  ), match => match[1].replace(/\D/g, "")));
  if (unidades.size !== 1 || !unidades.has(config.uc)) return "UC_NAO_CONFIRMADA";

  const atalhos = Array.from(document.querySelectorAll('button,a,[role="button"]')).filter(item =>
    item.getClientRects().length && getComputedStyle(item).visibility === "visible" &&
    !item.disabled && item.getAttribute("aria-disabled") !== "true" &&
    (item.getAttribute("aria-label") || item.innerText || "").trim().toLowerCase() === "estou sem luz",
  );
  if (atalhos.length !== 1) return "ATALHO_NAO_CONFIRMADO";
  if (window.__andradeAbriuFaltaDeLuz === config.uc) return "AGUARDANDO_FORMULARIO";
  window.__andradeAbriuFaltaDeLuz = config.uc;
  atalhos[0].click();
  return "ABRINDO_FORMULARIO";
})(__ANDRADE_CONFIG__);

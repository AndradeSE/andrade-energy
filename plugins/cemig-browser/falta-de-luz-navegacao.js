/* Navegação da UC confirmada. O worker sem ação explícita só abre Estou sem luz. */
(function (config) {
  if (window !== window.top ||
      !/^https:\/\/(www\.)?atendimento\.cemig\.com\.br$/.test(location.origin) ||
      !location.pathname.startsWith("/portal/")) return "FORA_DO_PORTAL";
  if (typeof config.uc !== "string" || !/^\d{6,20}$/.test(config.uc)) return "UC_INVALIDA";

  const texto = document.body?.innerText ?? "";
  if (config.acao === "acompanhar" || config.acao === "novo") {
    const ucs = new Set(Array.from(texto.matchAll(
      /voc[eê] est[aá] na unidade consumidora\s*(?:n[º°o.:]*)?\s*(\d[\d.-]*\d)/gi,
    ), m => m[1].replace(/\D/g, "")));
    if (ucs.size !== 1 || !ucs.has(config.uc)) return "UC_NAO_CONFIRMADA";
    const visivel = el => el.getClientRects().length && getComputedStyle(el).visibility === "visible";
    const controles = Array.from(document.querySelectorAll('button,a,[role="button"]'))
      .filter(el => visivel(el) && !el.disabled && el.getAttribute("aria-disabled") !== "true");
    const procurar = nome => controles.filter(el =>
      (el.getAttribute("aria-label") || el.innerText || "").trim().toLowerCase().replace(/\s+/g, " ") === nome);
    const aberto = /solicita[cç][aã]o aberta de falta de luz/i.test(texto);
    if (aberto && /estou sem luz|informar falta de luz/i.test(texto)) {
      const alvo = config.acao === "novo" ? "abrir chamado novamente" : "acompanhar atendimento";
      const botoes = procurar(alvo);
      if (window.__andradeAcaoLuz === config.uc + alvo) return "ACAO_ABERTA";
      if (botoes.length !== 1) return "AGUARDANDO_ACAO";
      window.__andradeAcaoLuz = config.uc + alvo;
      botoes[0].click();
      return "ACAO_ABERTA";
    }
    if (/informar falta de luz|voc[eê] deseja continuar/i.test(texto)) return "FORMULARIO_OU_REVISAO";
  }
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

/* Navegação da UC confirmada. O worker sem ação explícita só abre Estou sem luz. */
(function (config) {
  if (window !== window.top ||
      !/^https:\/\/(www\.)?atendimento\.cemig\.com\.br$/.test(location.origin) ||
      !location.pathname.startsWith("/portal/")) return "FORA_DO_PORTAL";
  if (typeof config.uc !== "string" || !/^\d{6,20}$/.test(config.uc)) return "UC_INVALIDA";

  const texto = document.body?.innerText ?? "";
  const visivel = el => el.getClientRects().length && getComputedStyle(el).visibility === "visible";
  const habilitado = el => visivel(el) && !el.disabled && el.getAttribute("aria-disabled") !== "true";
  const folhas = itens => itens.filter(el => !itens.some(outro => outro !== el && el.contains?.(outro)));
  const controles = Array.from(document.querySelectorAll('button,a,[role="button"]')).filter(habilitado);
  function procurar(nome) {
    const igual = el => [el.innerText, el.getAttribute("aria-label")].some(valor => {
      const label = (valor || "").trim().toLowerCase().replace(/\s+/g, " ");
      return label === nome || label === nome + " " + nome;
    });
    const encontrados = controles.filter(igual);
    if (encontrados.length) return encontrados;
    return folhas(Array.from(document.querySelectorAll("span,div,p,strong"))
      .filter(el => igual(el) && habilitado(el) && !el.closest?.('button,a,[aria-disabled="true"]')));
  }

  // A lista pode manter a UC antiga no cabeçalho até confirmar a seleção.
  if (/minhas unidades consumidoras|selecione unidades consumidoras|(?:n[º°]|n[uú]mero) d[ae] unidade consumidora\s*:/i.test(texto)
      && /selecionar/i.test(texto)) {
    const linhas = folhas(Array.from(document.querySelectorAll('label,li,div,[role="radio"],mat-radio-button,button'))
      .filter(el => {
        const ids = Array.from((el.innerText || "").matchAll(
          /(?:n[º°]|n[uú]mero) d[ae] unidade consumidora\s*:\s*(\d[\d.\/ \t\u00a0\u2010-\u2015-]*)/gi));
        return ids.length === 1 && ids[0][1].replace(/\D/g, "") === config.uc && habilitado(el);
      }));
    if (linhas.length !== 1) return "UC_NAO_CONFIRMADA";
    const linha = linhas[0];
    const radio = linha.closest?.('label,[role="radio"],mat-radio-button')?.querySelector('input[type="radio"]')
      || linha.querySelector?.('input[type="radio"],[role="radio"]');
    if (radio?.disabled) return "UC_NAO_CONFIRMADA";
    const marcado = radio?.checked || radio?.getAttribute("aria-checked") === "true";
    if (window.__andradeLinhaLuz !== linha) {
      window.__andradeLinhaLuz = linha;
      window.__andradeConfirmouLuz = false;
      linha.scrollIntoView?.({block:"center"});
      if (!marcado) (radio || linha).click();
    } else if ((!radio || marcado) && !window.__andradeConfirmouLuz) {
      const confirmar = procurar("selecionar");
      if (confirmar.length === 1) {
        window.__andradeConfirmouLuz = true;
        confirmar[0].click();
      }
    }
    return "SELECIONANDO_UC";
  }
  const ucs = new Set(Array.from(texto.matchAll(
    /voc[eê] est[aá] na unidade consumidora\s*(?:n[º°o.:]*)?\s*(\d[\d.-]*\d)/gi,
  ), m => m[1].replace(/\D/g, "")));
  if (ucs.size !== 1) return "UC_NAO_CONFIRMADA";
  if (!ucs.has(config.uc)) {
    const trocar = procurar("trocar");
    if (trocar.length !== 1) return "UC_NAO_CONFIRMADA";
    if (window.__andradeTrocaLuz !== config.uc) {
      window.__andradeTrocaLuz = config.uc;
      trocar[0].click();
    }
    return "SELECIONANDO_UC";
  }
  if (config.acao === "acompanhar" || config.acao === "novo") {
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

  const atalhos = procurar("estou sem luz");
  if (atalhos.length !== 1) return "ATALHO_NAO_CONFIRMADO";
  if (window.__andradeAbriuFaltaDeLuz === config.uc) return "AGUARDANDO_FORMULARIO";
  window.__andradeAbriuFaltaDeLuz = config.uc;
  atalhos[0].click();
  return "ABRINDO_FORMULARIO";
})(__ANDRADE_CONFIG__);

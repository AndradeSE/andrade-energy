/* Conferência sem envio. O único botão acionado é Avançar, que abre a revisão. */
(function (config) {
  if (window !== window.top ||
      !/^https:\/\/(www\.)?atendimento\.cemig\.com\.br$/.test(location.origin) ||
      !config.caminhoFormulario?.startsWith("/portal/") ||
      location.pathname !== config.caminhoFormulario) return "FORA_DO_FORMULARIO";

  const { uc, telefone, descricao, situacoes } = config;
  const opcoes = {
    ARVORE_CAIDA: "arvore caida sobre a rede",
    TRANSFORMADOR_CHAVE_ABERTA: "transformador com chave aberta",
    NAO_SEI_INFORMAR: "nao sei informar",
  };
  if (typeof uc !== "string" || !/^\d{6,20}$/.test(uc)) return "DADOS_INVALIDOS";
  const body = document.body?.innerText ?? "";
  // A página também exibe um protocolo da sessão fora da confirmação.
  // Leitura de protocolo só é válida com uma confirmação vinculada à UC.
  if (config.lerProtocolo === true) {
    const confirmacoes = Array.from(document.querySelectorAll('[role="dialog"],dialog,mat-dialog-container,main'))
      .filter(elemento => elemento.getClientRects().length)
      .map(elemento => elemento.innerText ?? "")
      .filter(texto => /(?:solicita[cç][aã]o|chamado)\s+(?:de falta de (?:luz|energia)\s+)?(?:registrad[oa]|realizad[oa])\s+com sucesso/i.test(texto) &&
        /falta de (?:luz|energia)/i.test(texto));
    const protocolos = new Set();
    // O protocolo de navegação do cabeçalho não identifica o atendimento.
    const paines = Array.from(document.querySelectorAll('[role="dialog"],dialog,mat-dialog-container,.modal.show,.modal.in,[aria-modal="true"]'))
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden")
      .map(el => el.innerText ?? "")
      .filter(t => /acompanhar atendimento/i.test(t) && /status/i.test(t) && /previs[aã]o de atendimento/i.test(t));
    if (paines.length) {
      const ucs = new Set(Array.from(body.matchAll(
        /voc[eê] est[aá] na unidade consumidora\s*(?:n[º°o.:]*)?\s*(\d[\d.-]*\d)/gi,
      ), m => m[1].replace(/\D/g, "")));
      if (ucs.size !== 1 || !ucs.has(uc) || !/solicita[cç][aã]o aberta de falta de luz/i.test(body))
        return "PROTOCOLO_NAO_CONFIRMADO";
      for (const painel of paines) {
        const numeros = [...painel.matchAll(/(?:^|\n)\s*protocolo\s*:\s*([0-9]{6,20})(?![\d./-])/gi)];
        if (numeros.length !== 1) return "PROTOCOLO_NAO_CONFIRMADO";
        protocolos.add(numeros[0][1]);
      }
      return protocolos.size === 1 ? "PROTOCOLO:" + [...protocolos][0] : "PROTOCOLO_NAO_CONFIRMADO";
    }
    for (const confirmacao of confirmacoes) {
      const unidadesConfirmadas = [...confirmacao.matchAll(/n[º°o.]\s*da unidade consumidora\s*:\s*([\d.-]+)/gi)];
      const numeros = [...confirmacao.matchAll(/\bprotocolo\s*:\s*([0-9][0-9./-]{0,119})/gi)];
      if (unidadesConfirmadas.length === 1 && unidadesConfirmadas[0][1].replace(/\D/g, "") === uc && numeros.length === 1) {
        protocolos.add(numeros[0][1]);
      }
    }
    return protocolos.size === 1 ? `PROTOCOLO:${[...protocolos][0]}` : "PROTOCOLO_NAO_CONFIRMADO";
  }
  if (!/^[1-9][0-9]9[0-9]{8}$/.test(telefone) ||
      typeof descricao !== "string" || !descricao.trim() || descricao.length > 1000 ||
      !Array.isArray(situacoes) || !situacoes.length || situacoes.length > 2 ||
      new Set(situacoes).size !== situacoes.length ||
      situacoes.some(id => !Object.hasOwn(opcoes, id)) ||
      (situacoes.includes("NAO_SEI_INFORMAR") && situacoes.length !== 1)) return "DADOS_INVALIDOS";
  const dialogos = Array.from(document.querySelectorAll('[role="dialog"],dialog,mat-dialog-container'))
    .filter(dialogo => dialogo.getClientRects().length &&
      /uma equipe da cemig ser[aá] enviada/i.test(dialogo.innerText ?? "") &&
      /voc[eê] deseja continuar/i.test(dialogo.innerText ?? ""));
  if (dialogos.length > 0) {
    const dialogo = dialogos[0];
    const unidade = (dialogo.innerText ?? "").match(/n[º°o.]\s*da unidade consumidora\s*:\s*([\d.-]+)/i);
    const solicitar = Array.from(dialogo.querySelectorAll("button")).filter(botao =>
      botao.getClientRects().length && (botao.innerText ?? "").trim().toLowerCase() === "solicitar",
    );
    return dialogos.length === 1 && unidade?.[1].replace(/\D/g, "") === uc && solicitar.length === 1
      ? "REVISAO_SEM_ENVIO"
      : "REVISAO_NAO_CONFIRMADA";
  }
  if (!/informar falta de luz/i.test(body)) return "FORA_DO_FORMULARIO";
  if (window.__andradeFaltaLuzRevisaoAberta === uc) return "AGUARDANDO_REVISAO";
  const unidades = new Set(Array.from(body.matchAll(
    /voc[eê] est[aá] na unidade consumidora\s*(?:n[º°o.:]*)?\s*(\d(?:[\d.-]*\d)?)/gi,
  ), match => match[1].replace(/\D/g, "")));
  if (unidades.size !== 1 || !unidades.has(uc)) return "UC_NAO_CONFIRMADA";

  function campoUnico(selector) {
    const campos = Array.from(document.querySelectorAll(selector)).filter(campo =>
      campo.getClientRects().length && getComputedStyle(campo).visibility === "visible" &&
      !campo.disabled && !campo.readOnly,
    );
    return campos.length === 1 ? campos[0] : null;
  }

  const campoDescricao = campoUnico('textarea[placeholder*="observação" i]') ?? campoUnico("textarea");
  const campoTelefone = campoUnico('input[type="tel"], input[inputmode="tel"], input[autocomplete="tel"]') ??
    campoUnico('input[type="text"]:not([placeholder*="buscar" i]):not([placeholder*="pesquisar" i])');
  if (!campoTelefone || !campoDescricao || campoTelefone.form !== campoDescricao.form ||
      !/celular para contato/i.test(body) || !/observaç(?:ão|ões)/i.test(body)) return "CAMPOS_NAO_CONFIRMADOS";

  const setTelefone = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  const setDescricao = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  const setMarcado = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")?.set;
  const caixas = Array.from(document.querySelectorAll('input[type="checkbox"]'));
  const opcoesEncontradas = Object.entries(opcoes).map(([id, label]) => ({
    id,
    caixas: caixas.filter(caixa => caixa.form === campoTelefone.form && !caixa.disabled &&
      Array.from(caixa.labels ?? []).some(rotulo =>
        rotulo.getClientRects().length && (rotulo.innerText ?? "").trim().toLowerCase()
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "") === label,
      )),
  }));
  const portalSemOpcoes = opcoesEncontradas.every(opcao => opcao.caixas.length === 0) &&
    !/árvore caída|transformador com chave aberta|não sei informar/i.test(body);
  const opcoesConfirmadas = portalSemOpcoes && situacoes[0] === "NAO_SEI_INFORMAR" ? [] : opcoesEncontradas;
  if (!setTelefone || !setDescricao || !setMarcado ||
      opcoesConfirmadas.some(opcao => opcao.caixas.length !== 1)) return "CAMPOS_NAO_CONFIRMADOS";

  setTelefone.call(campoTelefone, telefone);
  setDescricao.call(campoDescricao, descricao.trim());
  for (const opcao of opcoesConfirmadas) setMarcado.call(opcao.caixas[0], situacoes.includes(opcao.id));
  if (campoTelefone.value.replace(/\D/g, "") !== telefone ||
      campoDescricao.value !== descricao.trim() ||
      opcoesConfirmadas.some(opcao => opcao.caixas[0].checked !== situacoes.includes(opcao.id))) return "PREENCHIMENTO_NAO_CONFIRMADO";
  const avancar = Array.from(document.querySelectorAll('button')).filter(botao =>
    botao.getClientRects().length && getComputedStyle(botao).visibility === "visible" &&
    !botao.disabled && botao.getAttribute("aria-disabled") !== "true" &&
    (botao.innerText ?? "").trim().toLowerCase() === "avançar",
  );
  if (avancar.length !== 1 || (avancar[0].form && avancar[0].form !== campoTelefone.form)) {
    return "PREENCHIDO_SEM_ENVIO";
  }
  window.__andradeFaltaLuzRevisaoAberta = uc;
  avancar[0].click();
  return "AGUARDANDO_REVISAO";
})(__ANDRADE_CONFIG__);

/* Conferência sem envio. Este script não aciona botões nem submete formulários. */
(function (config) {
  if (window !== window.top ||
      !/^https:\/\/(www\.)?atendimento\.cemig\.com\.br$/.test(location.origin) ||
      !config.caminhoFormulario?.startsWith("/portal/") ||
      location.pathname !== config.caminhoFormulario) return "FORA_DO_FORMULARIO";

  const { uc, telefone, descricao } = config;
  if (!/^\d{6,20}$/.test(uc) || !/^[1-9][0-9]9[0-9]{8}$/.test(telefone) ||
      typeof descricao !== "string" || !descricao.trim() || descricao.length > 1000) return "DADOS_INVALIDOS";

  const body = document.body?.innerText ?? "";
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

  const campoTelefone = campoUnico('input[type="tel"]');
  const campoDescricao = campoUnico("textarea");
  if (!campoTelefone || !campoDescricao || !campoTelefone.form ||
      campoTelefone.form !== campoDescricao.form) return "CAMPOS_NAO_CONFIRMADOS";

  const setTelefone = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  const setDescricao = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  if (!setTelefone || !setDescricao) return "CAMPOS_NAO_CONFIRMADOS";

  setTelefone.call(campoTelefone, telefone);
  setDescricao.call(campoDescricao, descricao.trim());
  // Na conferência, não dispare eventos que o portal possa interpretar como avanço.
  if (campoTelefone.value.replace(/\D/g, "") !== telefone ||
      campoDescricao.value !== descricao.trim()) return "PREENCHIMENTO_NAO_CONFIRMADO";
  return "PREENCHIDO_SEM_ENVIO";
})(__ANDRADE_CONFIG__);

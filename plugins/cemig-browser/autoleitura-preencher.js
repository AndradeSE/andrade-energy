/* Prepares only the reading field. Advancing and submitting require separate steps. */
(function (config) {
  function digits(value) { return String(value || "").replace(/\D/g, ""); }
  function visible(element) { return element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible"; }
  function only(selector) {
    var elements = Array.from(document.querySelectorAll(selector)).filter(visible);
    return elements.length === 1 ? elements[0] : null;
  }
  if (window !== window.top ||
      !/^https:\/\/(www\.)?atendimento\.cemig\.com\.br$/.test(location.origin) ||
      !location.pathname.startsWith("/portal/")) return "FORA_DO_SERVICO";
  if (!/^\d{6,20}$/.test(config.uc) || !/^\d{1,9}$/.test(config.leitura) ||
      !/^\d{2}\/\d{2}\/\d{4}$/.test(config.dataLocal)) return "DADOS_INVALIDOS";

  var cookies = Array.from(document.querySelectorAll("button")).filter(function (el) {
    return visible(el) && !el.disabled && /^(rejeitar cookies|reject all)$/i.test(el.textContent.trim());
  });
  if (cookies.length === 1) {
    if (!window.__andradeCookiesLeitura) {
      window.__andradeCookiesLeitura = true;
      cookies[0].click();
    }
    return "SELECIONANDO_UC";
  }

  var body = document.body && document.body.innerText || "";
  // During Cemig's full-page loading overlay the previous list is removed.
  // No unit can be confirmed or selected until the portal restores its controls.
  if (!/unidade consumidora/i.test(body) && !only('input#referenceMonth')) {
    return "AGUARDANDO_CARREGAMENTO";
  }
  var unidades = Array.from(body.matchAll(/voc[eê] est[aá] na unidade consumidora\s*(?:n[º°o.:]*)?\s*(\d(?:[\d.\/ \u00a0\u2010-\u2015-]*\d)?)/gi));
  var unidadesConfirmadas = new Set(unidades.map(function (item) { return digits(item[1]); }));
  if (unidadesConfirmadas.size !== 1 || !unidadesConfirmadas.has(config.uc)) {
    var trocar = Array.from(document.querySelectorAll("button,a,[role=button]")).filter(function (el) {
      var label = (el.getAttribute("aria-label") || el.innerText || "").trim().replace(/\s+/g, " ");
      return visible(el) && !el.disabled && el.getAttribute("aria-disabled") !== "true" &&
        /^(trocar|trocar (?:a )?(?:unidade consumidora|unidade|uc))$/i.test(label);
    });
    if (unidadesConfirmadas.size === 1 && !unidadesConfirmadas.has(config.uc) &&
        trocar.length === 1 && window.__andradeTrocaLeitura !== config.uc) {
      window.__andradeTrocaLeitura = config.uc;
      trocar[0].click();
      return "SELECIONANDO_UC";
    }
    var rotuloUc = /N[º°] da unidade consumidora:\s*(\d(?:[\d.\/ \u00a0\u2010-\u2015-]*\d)?)/i;
    // Cemig also renders clickable UC rows without a native radio input.
    var rows = Array.from(document.querySelectorAll('label,li,div,[role="radio"],mat-radio-button')).filter(function (el) {
      if (!visible(el)) return false;
      var matches = Array.from((el.innerText || '').matchAll(/N[º°] da unidade consumidora:\s*([\d.-]+)/gi));
      return matches.length === 1 && digits(matches[0][1]) === config.uc;
    });
    var leafRows = rows.filter(function (el) {
      return !rows.some(function (other) { return other !== el && el.contains(other); });
    });
    if (leafRows.length === 1 && window.__andradeLinhaUcLeitura !== config.uc) {
      window.__andradeLinhaUcLeitura = config.uc;
      var row = leafRows[0];
      if (row.scrollIntoView) row.scrollIntoView({ block: 'center' });
      if (row.getBoundingClientRect && typeof MouseEvent !== 'undefined') {
        var rect = row.getBoundingClientRect();
        row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true,
          clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }));
      } else row.click();
      return 'SELECIONANDO_UC';
    }
    var linhas = new Map();
    var radios = Array.from(document.querySelectorAll('input[type="radio"],[role="radio"]')).filter(function (radio) {
      if (radio.disabled || radio.getAttribute("aria-disabled") === "true") return false;
      var node = radio;
      for (var depth = 0; node && depth < 12; depth++, node = node.parentElement) {
        var text = node.innerText || "";
        var matches = Array.from(text.matchAll(/N[º°] da unidade consumidora:\s*(\d(?:[\d.\/ \u00a0\u2010-\u2015-]*\d)?)/gi));
        if (matches.length > 1) return false;
        if (matches.length === 1) {
          if (!visible(node) || digits(matches[0][1]) !== config.uc) return false;
          linhas.set(radio, node);
          return true;
        }
      }
      return false;
    });
    if (radios.length === 1 && !radios[0].checked && radios[0].getAttribute("aria-checked") !== "true") {
      var linha = linhas.get(radios[0]);
      if (linha && typeof linha.click === "function") linha.click();
      else radios[0].click();
      return "SELECIONANDO_UC";
    }
    var linhaMarcada = leafRows.length === 1 && window.__andradeLinhaUcLeitura === config.uc;
    if ((radios.length === 1 && (radios[0].checked || radios[0].getAttribute("aria-checked") === "true")) ||
        (radios.length === 0 && linhaMarcada)) {
      var selecionar = Array.from(document.querySelectorAll("button,a,[role=button]")).filter(function (el) {
        return visible(el) && !el.disabled && el.getAttribute("aria-disabled") !== "true" &&
          /^selecionar$/i.test((el.innerText || el.textContent || "").trim());
      });
      if (selecionar.length === 1 && window.__andradeConfirmandoUcLeitura !== config.uc) {
        window.__andradeConfirmandoUcLeitura = config.uc;
        // Selecting a UC returns to Home without reloading the SPA. The service
        // must be opened again for the new UC, even if it was opened before.
        window.__andradeHomeLeitura = false;
        window.__andradeAbrindoServicoLeitura = false;
        window.__andradeAbrindoLeitura = false;
        selecionar[0].click();
        return "SELECIONANDO_UC";
      }
    }
    var selects = Array.from(document.querySelectorAll("select")).filter(visible).flatMap(function (select) {
      return Array.from(select.options).filter(function (option) {
        var text = option.textContent.trim();
        var match = text.match(rotuloUc);
        return !select.disabled && !option.disabled && (/^[\d.\s-]+$/.test(text) || match) && digits(match ? match[1] : text) === config.uc;
      }).map(function (option) { return { select: select, option: option }; });
    });
    if (selects.length === 1 && selects[0].select.value !== selects[0].option.value) {
      var select = selects[0].select;
      select.value = selects[0].option.value;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return "SELECIONANDO_UC";
    }
    var controles = Array.from(document.querySelectorAll("button,a,[role=button]")).filter(function (el) {
      var match = (el.innerText || "").trim().match(/N[º°] da unidade consumidora:\s*(\d(?:[\d.\/ \u00a0\u2010-\u2015-]*\d)?)/i);
      return visible(el) && !el.disabled && match && digits(match[1]) === config.uc;
    });
    if (controles.length === 1 && window.__andradeUcLeituraSelecionada !== config.uc) {
      window.__andradeUcLeituraSelecionada = config.uc;
      controles[0].click();
      return "SELECIONANDO_UC";
    }
    var lista = Array.from(body.matchAll(/N[º°] da unidade consumidora:\s*(\d(?:[\d.\/ \u00a0\u2010-\u2015-]*\d)?)/gi))
      .map(function (item) { return digits(item[1]); });
    if (lista.length && !lista.includes(config.uc)) {
      var proximos = Array.from(document.querySelectorAll("button,a,[role=button]")).filter(function (el) {
        var label = (el.getAttribute("aria-label") || el.innerText || "").trim();
        return visible(el) && !el.disabled && el.getAttribute("aria-disabled") !== "true" &&
          /^(pr[oó]xim[oa]( p[aá]gina)?)$/i.test(label);
      });
      var pagina = lista.join(",");
      var visitadas = window.__andradePaginasLeitura || (window.__andradePaginasLeitura = new Set());
      if (proximos.length === 1 && visitadas.size < 10 && !visitadas.has(pagina)) {
        visitadas.add(pagina);
        proximos[0].click();
        return "SELECIONANDO_UC";
      }
    }
    return "UC_NAO_CONFIRMADA";
  }

  var servicos = Array.from(document.querySelectorAll("button,a,[role=button]")).filter(function (el) {
    return visible(el) && !el.disabled && el.getAttribute("aria-disabled") !== "true" &&
      /^informar leitura$/i.test((el.innerText || el.textContent || "").trim());
  });
  if (servicos.length === 1 && !window.__andradeAbrindoServicoLeitura) {
    window.__andradeAbrindoServicoLeitura = true;
    servicos[0].click();
    return "ABRINDO_FORMULARIO";
  }

  if (location.pathname !== "/portal/services/inform-reading") return "FORA_DO_SERVICO";
  var botoes = Array.from(document.querySelectorAll("button")).filter(function (botao) {
    return visible(botao) && !botao.disabled &&
      botao.textContent.trim().replace(/\s+/g, " ") === "Informar leitura atual";
  });
  if (botoes.length === 1 && !only("input#referenceMonth") && !window.__andradeAbrindoLeitura) {
    window.__andradeAbrindoLeitura = true;
    botoes[0].click();
    return "ABRINDO_FORMULARIO";
  }

  var referencia = only("input#referenceMonth");
  var periodo = only("input#period");
  var ultima = only("input#lastReading");
  var leitura = only('input[id^="03 - Leitura consumo"]');
  if (!referencia || !periodo || !ultima || !leitura || leitura.disabled || leitura.readOnly) return "FORMULARIO_NAO_CONFIRMADO";
  if (referencia.value.trim().toLowerCase() !== config.referencia) return "REFERENCIA_DIVERGENTE";

  var janela = periodo.value.trim().match(/^(\d{2})\/(\d{2})\s+a\s+(\d{2})\/(\d{2})$/i);
  if (!janela) return "PERIODO_NAO_CONFIRMADO";
  var inicio = Number(janela[2] + janela[1]);
  var fim = Number(janela[4] + janela[3]);
  var hoje = Number(config.dataLocal.slice(3, 5) + config.dataLocal.slice(0, 2));
  var partesHoje = config.dataLocal.split("/");
  var anoHoje = Number(partesHoje[2]);
  var mesHoje = Number(partesHoje[1]);
  var diaHoje = Number(partesHoje[0]);
  var hojeUtc = Date.UTC(anoHoje, mesHoje - 1, diaHoje);
  var dataHoje = new Date(hojeUtc);
  if (dataHoje.getUTCDate() !== diaHoje || dataHoje.getUTCMonth() !== mesHoje - 1) return "DADOS_INVALIDOS";

  var anoReferencia = Number(referencia.value.trim().split("/").pop());
  if (!Number.isInteger(anoReferencia) || anoReferencia < 2000 || anoReferencia > 9999) return "REFERENCIA_DIVERGENTE";
  function dataPortal(ano, dia, mes) {
    var data = new Date(Date.UTC(ano, Number(mes) - 1, Number(dia)));
    return data.getUTCDate() === Number(dia) && data.getUTCMonth() === Number(mes) - 1
      ? data.getTime() : NaN;
  }
  var inicioUtc = dataPortal(anoReferencia - (inicio > fim ? 1 : 0), janela[1], janela[2]);
  var fimUtc = dataPortal(anoReferencia, janela[3], janela[4]);
  if (!Number.isFinite(inicioUtc) || !Number.isFinite(fimUtc) ||
      fimUtc - inicioUtc > 31 * 86400000 || hojeUtc < inicioUtc || hojeUtc > fimUtc) return "FORA_DO_PERIODO";

  var leituraAnterior = ultima.value.trim();
  if (leituraAnterior !== "-" &&
      (!/^\d{1,9}$/.test(leituraAnterior) || Number(config.leitura) < Number(leituraAnterior))) {
    return "LEITURA_REQUER_REVISAO";
  }
  if (leitura.value && leitura.value !== config.leitura) return "CAMPO_JA_PREENCHIDO";
  if (config.somenteConferencia && !window.__andradeBloqueioAutoleitura) {
    window.__andradeBloqueioAutoleitura = true;
    document.addEventListener("click", function (event) {
      var botao = event.target.closest && event.target.closest("button,input[type=submit]");
      var rotulo = botao && (botao.innerText || botao.value || "").trim();
      if (rotulo === "Avançar") {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    document.addEventListener("submit", function (event) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }
  var setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(leitura, config.leitura);
  leitura.dispatchEvent(new Event("input", { bubbles: true }));
  leitura.dispatchEvent(new Event("change", { bubbles: true }));
  if (leitura.value !== config.leitura) return "PREENCHIMENTO_NAO_CONFIRMADO";
  if (config.somenteConferencia || config.abrirRevisao !== true) return "LEITURA_PREENCHIDA";

  var avancar = Array.from(document.querySelectorAll("button")).filter(function (el) {
    return visible(el) && !el.disabled && el.textContent.trim() === "Avançar";
  });
  if (avancar.length !== 1) return "AVANCO_NAO_CONFIRMADO";
  if (!window.__andradeAutoleituraAvancou) {
    window.__andradeAutoleituraAvancou = true;
    avancar[0].click();
  }
  return "AGUARDANDO_CONFIRMACAO";
})(__ANDRADE_CONFIG__);

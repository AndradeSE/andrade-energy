(function (config) {
  if (window !== window.top ||
      !/^https:\/\/(www\.)?atendimento\.cemig\.com\.br$/.test(location.origin) ||
      location.pathname !== "/portal/services/inform-reading") return { estado: "EM_REVISAO" };

  var texto = document.body && document.body.innerText || "";
  // First submission for a UC can require Cemig's additional billing consent.
  // Only the explicitly reserved reading may authorize this exact dialog.
  var autorizacoes = Array.from(document.querySelectorAll('[role="dialog"],dialog')).filter(function (el) {
    return el.getClientRects().length && /Autorizar faturamento/i.test(el.innerText || '') &&
      /utilizando as leituras por mim informadas/i.test((el.innerText || '').replace(/\s+/g, ' ')) &&
      /posso desistir dessa autorização/i.test((el.innerText || '').replace(/\s+/g, ' '));
  });
  if (autorizacoes.length === 1) {
    var uc = Array.from(texto.matchAll(/voc[eê] est[aá] na unidade consumidora\s*n[º°o.:]*\s*([\d.-]+)/gi));
    var leituras = Array.from(document.querySelectorAll('input[id^="03 - Leitura consumo"]'));
    var referencias = Array.from(document.querySelectorAll('input#referenceMonth'));
    if (config.envioReservado !== true || uc.length !== 1 || uc[0][1].replace(/\D/g, '') !== config.uc ||
        leituras.length !== 1 || leituras[0].value !== config.leitura || referencias.length !== 1 ||
        referencias[0].value.trim().toLowerCase() !== config.referencia) return { estado: 'EM_REVISAO' };
    var autorizar = Array.from(autorizacoes[0].querySelectorAll('button')).filter(function (el) {
      return el.getClientRects().length && !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
        /^Estou ciente e quero autorizar$/i.test((el.innerText || el.textContent || '').trim());
    });
    if (autorizar.length === 1 && !window.__andradeAutoleituraAutorizada) {
      window.__andradeAutoleituraAutorizada = true;
      autorizar[0].click();
    }
    return { estado: 'AGUARDANDO' };
  }
  var recibo = texto.split(/Sua solicitação foi registrada com sucesso/i);
  if (recibo.length === 1) return { estado: "AGUARDANDO" };
  if (recibo.length !== 2 || !/Tudo certo!/i.test(recibo[0])) return { estado: "EM_REVISAO" };

  var protocolo = recibo[1].match(/(?:^|\n)\s*Protocolo\s+([0-9]{6,30})(?=\s|$)/i);
  var unidade = recibo[1].match(/Número da unidade consumidora\s+([\d.-]+)/i);
  var referencia = recibo[1].match(/Período de referência\s+([\p{L}]+\/\d{4})/iu);
  var data = recibo[1].match(/Data da autorização\s+(\d{2}\/\d{2}\/\d{4})/i);
  if (!protocolo || !unidade || !referencia || !data ||
      unidade[1].replace(/\D/g, "") !== config.uc ||
      referencia[1].toLowerCase() !== config.referencia ||
      data[1] !== config.dataLocal) return { estado: "EM_REVISAO" };

  var estimativa = recibo[1].match(/Valor estimado\s+R\$\s*([\d.]+,\d{2})/i);
  return { estado: "ENVIADA", protocolo: protocolo[1],
    estimativa: estimativa ? Number(estimativa[1].replace(/\./g, "").replace(",", ".")) : null };
})(__ANDRADE_CONFIG__);

/* Runs only in the official Cemig top frame. Never solves challenges or submits a protocol. */
(function (config) {
  function text(el) { return String(el.innerText || el.textContent || el.value || '').replace(/\s+/g, ' ').trim(); }
  function visible(el) { return !!el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'; }
  function result(state, message) { return JSON.stringify({state:state,message:message}); }
  if (!/^https:\/\/(?:www\.)?(?:atende|atendimento)\.cemig\.com\.br(?::443)?(?:\/|$)/i.test(location.href)) return result('PAUSADO','Domínio fora do fluxo autorizado.');
  if (!document.body) return result('CARREGANDO','Aguardando a página da Cemig.');
  var body=text(document.body);
  if (/verify you are human|verifique se voce e humano|performing security verification/i.test(body)) return result('VERIFICACAO','Conclua a verificação de segurança nesta mesma sessão.');
  if (/\/Login\/?$/i.test(location.pathname) && /(?:usu[aá]rio(?:\s+e\/ou|\s+ou|\s+e)\s+senha|senha)\s+(?:inv[aá]lid[ao]s?|incorret[ao]s?)/i.test(body)) return result('CREDENCIAIS_RECUSADAS','A Cemig recusou o acesso salvo.');
  if (/\/Login\/?$/i.test(location.pathname) || document.querySelector('input[type=password]') || /entrar com senha/i.test(body)) return result('LOGIN','Entre na Cemig. A continuação ocorrerá nesta mesma sessão.');
  if (!config.geradora || !/^\d{6,20}$/.test(config.geradora)) return result('PAUSADO','Confira a UC geradora no cadastro da usina.');
  if (!location.pathname.includes('compensation-gd')) {
    if (!config.iniciado) return result('PRONTO','Login confirmado. Toque em Continuar rateio para abrir o serviço.');
    var authenticatedHome=/minhas unidades consumidoras/i.test(body)||/voc[eê] est[aá] na unidade consumidora\s*(?:n[º°o.:]*)?\s*[\d.\-]{6,}/i.test(body);
    if (!/^https:\/\/(?:www\.)?atendimento\.cemig\.com\.br(?::443)?\/portal\/home(?:[/?#]|$)/i.test(location.href) || !authenticatedHome) return result('AGUARDANDO_LOGIN','Aguardando o retorno normal do login da Cemig antes de abrir o serviço.');
    location.assign(location.origin+'/portal/services/compensation-gd');
    return result('NAVEGANDO','Abrindo compensação de geração distribuída.');
  }
  if (/template inv[aá]lido|arquivo inv[aá]lido|arquivo rejeitado/i.test(body)) {
    var d=window.__andradeFileDiagnostic;
    var info=d?' Diagnóstico: '+d.bytes+' bytes; '+d.mime+'; leitura '+(d.readable?'OK':'pendente/falhou')+(d.readable?'; '+d.lines+' linhas; 4 colunas '+(d.columnsOk?'OK':'inválidas'):'')+'.':'';
    return result('ARQUIVO_RECUSADO','A Cemig recusou o CSV.'+info+' Nenhum protocolo foi enviado.');
  }
  var controls=Array.from(document.querySelectorAll('button,input[type=submit],a')).filter(visible);
  function clickUnique(label) {
    var found=controls.filter(function(el){return text(el).toLowerCase()===label.toLowerCase() && !el.disabled;});
    if(found.length!==1)return false;
    var key=location.href+'|'+label+'|'+body;
    if(window.__andradeLastStep===key)return false;
    window.__andradeLastStep=key;found[0].click();return true;
  }
  if (controls.some(function(el){return /^Solicitar cadastro$/i.test(text(el));})) return result('REVISAO','A Cemig abriu a revisão da UC geradora e do CSV.');
  if (!config.iniciado) return result('PRONTO','Toque em Continuar rateio para avançar até a revisão.');
  // The mobile portal renders UC choices as radio labels, not buttons.
  var radios=Array.from(document.querySelectorAll('input[type=radio],[role=radio]'));
  var exactRadios=radios.filter(function(radio){
    if(radio.disabled||radio.getAttribute('aria-disabled')==='true')return false;
    var node=radio;
    for(var depth=0;node&&depth<5;depth++,node=node.parentElement){
      var matches=Array.from(text(node).matchAll(/N[º°] da unidade consumidora:\s*([\d.\-]+)/gi));
      if(matches.length>1)return false;
      if(matches.length===1)return visible(node)&&matches[0][1].replace(/\D/g,'')===config.geradora;
    }
    return false;
  });
  if(exactRadios.length===1){
    var radio=exactRadios[0];
    if(!radio.checked&&radio.getAttribute('aria-checked')!=='true'){radio.click();return result('UC','UC geradora selecionada pelo cadastro.');}
    if(clickUnique('Avançar'))return result('MODALIDADE','UC confirmada. Abrindo modalidade.');
  }
  var ucButtons=controls.filter(function(el){var match=text(el).match(/Nº da unidade consumidora:\s*([\d.\-]+)/i);return match&&match[1].replace(/\D/g,'')===config.geradora;});
  if(ucButtons.length===1){
    if(window.__andradeSelectedUc!==config.geradora){ucButtons[0].click();window.__andradeSelectedUc=config.geradora;return result('UC','UC geradora selecionada pelo cadastro.');}
    if(clickUnique('Avançar'))return result('MODALIDADE','UC confirmada. Abrindo modalidade.');
  }
  if (clickUnique('Realizar cadastro')) return result('CADASTRO','Abrindo seleção da UC geradora.');
  var selects=Array.from(document.querySelectorAll('select')).filter(visible);
  var ucSelect=selects.filter(function(s){return Array.from(s.options).some(function(o){return String(o.textContent).replace(/\D/g,'')===config.geradora;});});
  if(ucSelect.length===1){
    var select=ucSelect[0], options=Array.from(select.options).filter(function(o){return String(o.textContent).replace(/\D/g,'')===config.geradora;});
    if(options.length!==1)return result('PAUSADO','Mais de uma UC corresponde ao cadastro. Confira no portal.');
    if(select.value!==options[0].value){select.value=options[0].value;select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));return result('UC','UC geradora selecionada pelo cadastro.');}
    if(clickUnique('Avançar'))return result('MODALIDADE','UC confirmada. Abrindo modalidade.');
  }
  if (/selecione o tipo de modalidade/i.test(body)) {
    var mode=selects.filter(function(s){return Array.from(s.options).some(function(o){return text(o)==='Autoconsumo remoto';});});
    if(mode.length===1){var option=Array.from(mode[0].options).find(function(o){return text(o)==='Autoconsumo remoto';});if(mode[0].value!==option.value){mode[0].value=option.value;mode[0].dispatchEvent(new Event('change',{bubbles:true}));return result('MODALIDADE','Autoconsumo remoto selecionado.');}if(clickUnique('Avançar'))return result('ALOCACAO','Abrindo alocação de créditos.');}
    var combos=Array.from(document.querySelectorAll('[role=combobox]')).filter(visible);
    if(combos.length===1&&/^Autoconsumo remoto$/.test(text(combos[0]))&&clickUnique('Avançar'))return result('ALOCACAO','Modalidade confirmada. Abrindo alocação.');
    return result('PAUSADO','Confira a modalidade no portal e continue na mesma sessão.');
  }
  var tabs=Array.from(document.querySelectorAll('[role=tab]')).filter(visible).filter(function(el){return text(el)==='Inserir por anexo';});
  if(tabs.length===1&&tabs[0].getAttribute('aria-selected')!=='true'){tabs[0].click();return result('ANEXO','Abrindo envio por anexo.');}
  if((config.anexado||window.__andradeAttachmentDelivered===config.geradora+'|'+config.arquivo)&&body.includes(config.arquivo)&&clickUnique('Avançar'))return result('ANEXO','CSV aceito. Abrindo a revisão da Cemig.');
  var files=Array.from(document.querySelectorAll('input[type=file]')).filter(function(el){return !el.disabled;});
  if(files.length===1){
    if(config.anexoAutomatico&&config.arquivo&&!config.anexado){
      var attachmentKey=config.geradora+'|'+config.arquivo;
      if(window.__andradeAttachmentRequested!==attachmentKey){
        window.__andradeAttachmentRequested=attachmentKey;
        if(typeof config.conteudoCsv==='string'&&config.conteudoCsv.length>0&&config.conteudoCsv.length<=180000&&typeof File==='function'&&typeof DataTransfer==='function'){
          var prepared=new File([config.conteudoCsv],config.arquivo,{type:'text/csv'});
          var transfer=new DataTransfer();transfer.items.add(prepared);
          files[0].files=transfer.files;
          files[0].dispatchEvent(new Event('input',{bubbles:true}));
          files[0].dispatchEvent(new Event('change',{bubbles:true}));
          window.__andradeAttachmentDelivered=attachmentKey;
          return result('ANEXO','CSV preparado entregue ao portal para validação.');
        }
        files[0].click();
        return result('ANEXO','Anexando o arquivo conferido no aplicativo.');
      }
      return result('ANEXO','Aguardando o portal validar o anexo.');
    }
    return result('ANEXO','Selecione o campo de anexo: será oferecido somente o CSV preparado.');
  }
  return result('PAUSADO','Confira esta etapa do portal e toque em Continuar rateio. Nenhum protocolo foi enviado.');
})(__ANDRADE_CONFIG__);

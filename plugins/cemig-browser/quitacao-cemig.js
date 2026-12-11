(function (cfg) {
  // Consulta o "Histórico de contas" do portal Cemig Atende (GraphQL do próprio portal),
  // reaproveitando os cabeçalhos da sessão logada. Somente leitura: não paga nem altera nada.
  if (location.protocol !== "https:" || !/^(www\.)?atendimento\.cemig\.com\.br$/.test(location.hostname)) return "FORA_PORTAL";
  var w = window;
  var digitos = function (v) { return String(v == null ? "" : v).replace(/\D/g, "").replace(/^0+/, ""); };
  var cabecalho = function (h, nome) {
    var chave = Object.keys(h || {}).find(function (k) { return k.toLowerCase() === nome; });
    return chave ? String(h[chave] || "") : "";
  };
  if (w.__aeQuitacao && w.__aeQuitacao.resultado) return "RESULTADO:" + JSON.stringify(w.__aeQuitacao.resultado);
  if (w.__aeQuitacao && w.__aeQuitacao.erro) return "ERRO:" + w.__aeQuitacao.erro;
  if (!w.__aeQuitacao) {
    var estado = w.__aeQuitacao = { inicio: Date.now(), capturas: {}, init: null, aberto: 0 };
    var original = w.fetch;
    w.fetch = function (entrada, init) {
      var url = typeof entrada === "string" ? entrada : (entrada && entrada.url) || "";
      var promessa = original.apply(this, arguments);
      if (/\/graphql(\?|$)/.test(url) && init && typeof init.body === "string") {
        try {
          var corpo = JSON.parse(init.body);
          // Antes do login o portal também consulta, sem sessão: prefere sempre os cabeçalhos autenticados.
          var cabecalhos = {};
          if (init.headers && typeof init.headers.forEach === "function" && !Array.isArray(init.headers)) init.headers.forEach(function (v, k) { cabecalhos[k] = v; });
          else if (Array.isArray(init.headers)) init.headers.forEach(function (p) { cabecalhos[p[0]] = p[1]; });
          else cabecalhos = Object.assign({}, init.headers || {});
          var autenticada = Object.keys(cabecalhos).some(function (k) { return /^authorization$/i.test(k) && String(cabecalhos[k] || "").length > 20; });
          var nota = (autenticada ? 2 : 0) + (cabecalho(cabecalhos, "p-id") ? 1 : 0);
          if (!estado.init || nota >= estado.init.nota)
            estado.init = { url: url, headers: cabecalhos, credentials: init.credentials || "include", nota: nota };
          var nome = corpo.operationName || "";
          promessa.then(function (r) { return r.clone().json(); })
            .then(function (j) { estado.capturas[nome] = { corpo: corpo, resposta: j }; })
            .catch(function () {});
        } catch (e) {}
      }
      return promessa;
    };
    return "PREPARANDO";
  }
  var estado = w.__aeQuitacao;
  if (estado.consultando) return "CONSULTANDO";
  if (!estado.aberto) {
    // Só consulta com a conta aberta; sem sessão, quem chama volta ao login.
    if (!/minhas unidades consumidoras|servi[cç]os essenciais|voc[eê] est[aá] na unidade consumidora/i.test((document.body && document.body.innerText) || ""))
      return Date.now() - estado.inicio > 30000 ? "SEM_SESSAO" : "PREPARANDO";
    estado.aberto = Date.now();
    // Abre o histórico de contas dentro do próprio app (sem recarregar a página), o que dispara as consultas.
    try {
      if (w.next && w.next.router) w.next.router.push("/services/bills-history");
      else { history.pushState({}, "", "/portal/services/bills-history"); w.dispatchEvent(new PopStateEvent("popstate")); }
    } catch (e) {}
    return "PREPARANDO";
  }
  if (!estado.init) return Date.now() - estado.aberto > 45000 ? "ERRO:SEM_SESSAO_GRAPHQL" : "PREPARANDO";
  if (!estado.capturas.SiteListByBusinessPartnerV2 && Date.now() - estado.aberto < 20000) return "PREPARANDO";
  estado.consultando = true;

  // Mesma lista que a home do portal usa em "Minhas unidades consumidoras".
  var QUERY_SITES = "query SiteListByBusinessPartnerV2($input: SiteListByBusinessPartnerV2InputDTO!) { siteListByBusinessPartnerV2(input: $input) { sites { id owner clientNumber siteNumber contract contractAccount consumerUnit status } pagesCount sitesCount } }";
  var QUERY_RELACOES = "query ListBusinessPartnerRelation { listBusinessPartnerRelation { businessPartner pIdRelation } }";
  var QUERY_CONTAS = "query BillsHistory($input: BillsHistoryInputDTO!) { billsHistory(input: $input) { bills { billIdentifier status value referenceMonth dueDate site { id contract siteNumber contractAccount clientNumber } } } }";
  function gql(nome, query, variaveis) {
    var headers = Object.assign({}, estado.init.headers || {}, { "content-type": "application/json", "explicit-action": "true" });
    return fetch(estado.init.url, {
      method: "POST", credentials: estado.init.credentials, headers: headers,
      body: JSON.stringify({ operationName: nome, variables: variaveis, query: query }),
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.errors && j.errors.length) throw new Error(nome + ":" + (j.errors[0].message || "erro"));
      return j.data;
    });
  }
  var ucs = (cfg.ucs || []).map(digitos).filter(Boolean);
  // consumerUnit é o número novo da UC (o que vem na conta); siteNumber é a instalação antiga.
  var campos = ["consumerUnit", "siteNumber", "contract", "contractAccount", "clientNumber", "id"];
  var achar = function (sites, uc) { return sites.find(function (s) { return campos.some(function (c) { return digitos(s[c]) === uc; }); }); };
  var pId = cabecalho(estado.init.headers, "p-id");
  var pIdRelation = cabecalho(estado.init.headers, "p-id-relation");
  var capturada = estado.capturas.SiteListByBusinessPartnerV2;
  var encontrados = [];
  function completo() { return ucs.every(function (uc) { return achar(encontrados, uc); }); }
  function listar(input, pagina) {
    return gql("SiteListByBusinessPartnerV2", QUERY_SITES, { input: Object.assign({}, input, { pageNumber: pagina, pageSize: 200 }) }).then(function (d) {
      var lista = d.siteListByBusinessPartnerV2 || {};
      encontrados = encontrados.concat(lista.sites || []);
      if (!completo() && pagina < Math.min(Number(lista.pagesCount) || 1, 10)) return listar(input, pagina + 1);
    });
  }
  function tentar(inputs) {
    return inputs.reduce(function (p, input) {
      return p.then(function () {
        if (completo()) return;
        return listar(input, 1).catch(function (e) { estado.ultimoErroSites = String(e && e.message || e).slice(0, 200); });
      });
    }, Promise.resolve());
  }
  var entradas = [];
  if (capturada && capturada.corpo.variables && capturada.corpo.variables.input) entradas.push(capturada.corpo.variables.input);
  if (pId) entradas.push({ pId: pId, pIdRelation: pIdRelation });
  entradas.push({});
  var buscaSites = tentar(entradas).then(function () {
    if (completo()) return;
    // Quem representa mais de um titular: procura a UC em cada vínculo.
    return gql("ListBusinessPartnerRelation", QUERY_RELACOES, {}).then(function (d) {
      return tentar((d.listBusinessPartnerRelation || []).filter(function (r) { return r.pIdRelation; }).slice(0, 10)
        .map(function (r) { return { pId: pId || r.pIdRelation, pIdRelation: r.pIdRelation }; }));
    }).catch(function (e) { estado.ultimoErroSites = estado.ultimoErroSites || String(e && e.message || e).slice(0, 200); });
  }).then(function () { return encontrados; });
  buscaSites.then(function (sites) {
    // Nenhuma unidade é falha de leitura, nunca "UC sem cadastro".
    if (!sites.length) throw new Error((estado.ultimoErroSites || "SEM_UNIDADES") +
      " [pId:" + (pId ? "sim" : "nao") + " consultas:" + Object.keys(estado.capturas).join(",") + "]");
    var porUc = ucs.map(function (uc) { return { uc: uc, site: achar(sites, uc) || null }; });
    var resultado = { sites: sites.length, contas: [], semSite: [], falhas: [], naoLidas: [], erroSites: estado.ultimoErroSites || null };
    var fila = porUc.filter(function (p) { if (!p.site) resultado.semSite.push(p.uc); return !!p.site; });
    return fila.reduce(function (anterior, p) {
      return anterior.then(function () {
        return gql("BillsHistory", QUERY_CONTAS, { input: { siteId: p.site.id } }).then(function (d) {
          ((d.billsHistory && d.billsHistory.bills) || []).forEach(function (b) {
            resultado.contas.push({ uc: p.uc, status: b.status, valor: b.value, referencia: b.referenceMonth, vencimento: b.dueDate });
          });
        }).catch(function (e) { resultado.naoLidas.push(p.uc); resultado.falhas.push(String(e && e.message || e).slice(0, 80)); });
      });
    }, Promise.resolve()).then(function () {
      if (fila.length && resultado.falhas.length === fila.length) throw new Error(resultado.falhas[0]);
      estado.resultado = resultado;
    });
  }).catch(function (e) { estado.erro = String(e && e.message || e).slice(0, 400); });
  return "CONSULTANDO";
})(__ANDRADE_CONFIG__);

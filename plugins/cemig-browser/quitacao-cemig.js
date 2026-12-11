(function (cfg) {
  // Consulta o "Histórico de contas" do portal Cemig Atende (GraphQL do próprio portal),
  // reaproveitando os cabeçalhos da sessão logada. Somente leitura: não paga nem altera nada.
  if (location.protocol !== "https:" || !/^(www\.)?atendimento\.cemig\.com\.br$/.test(location.hostname)) return "FORA_PORTAL";
  var w = window;
  var digitos = function (v) { return String(v == null ? "" : v).replace(/\D/g, "").replace(/^0+/, ""); };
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
          var autenticada = Object.keys(cabecalhos).some(function (k) { return /authorization|token/i.test(k) && String(cabecalhos[k] || "").length > 20; });
          if (!estado.init || autenticada || !estado.init.autenticada)
            estado.init = { url: url, headers: cabecalhos, credentials: init.credentials || "include", autenticada: autenticada };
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
  if (!estado.capturas.SiteListPaginated && Date.now() - estado.aberto < 20000) return "PREPARANDO";
  estado.consultando = true;

  var QUERY_SITES = "query SiteListPaginated($input: SiteListPaginatedInputDTO!) { siteListPaginated(input: $input) { sites { id owner clientNumber siteNumber contract contractAccount status } sitesCount } }";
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
  function ampliar(v) {
    // Repete as variáveis que o portal usou, pedindo uma página maior.
    var copia = JSON.parse(JSON.stringify(v || { input: {} }));
    var alvo = copia.input || copia;
    ["pageSize", "limit", "size", "take", "perPage", "first"].forEach(function (k) { if (k in alvo) alvo[k] = 200; });
    ["page", "offset", "skip", "pageNumber"].forEach(function (k) { if (k in alvo) alvo[k] = typeof alvo[k] === "number" && k !== "offset" && k !== "skip" ? Math.min(alvo[k], 1) : 0; });
    return copia;
  }
  var ucs = (cfg.ucs || []).map(digitos).filter(Boolean);
  var capturaSites = estado.capturas.SiteListPaginated;
  var sitesIniciais = capturaSites && capturaSites.resposta && capturaSites.resposta.data &&
    capturaSites.resposta.data.siteListPaginated ? capturaSites.resposta.data.siteListPaginated.sites || [] : [];
  var buscaSites = capturaSites
    ? gql("SiteListPaginated", QUERY_SITES, ampliar(capturaSites.corpo.variables)).then(function (d) {
        return (d.siteListPaginated && d.siteListPaginated.sites) || sitesIniciais;
      }).catch(function (e) { estado.ultimoErroSites = String(e && e.message || e).slice(0, 120); return sitesIniciais; })
    : [{ input: { page: 1, pageSize: 200 } }, { input: { offset: 0, limit: 200 } }, { input: {} }].reduce(function (p, v) {
        return p.then(function (achados) {
          if (achados && achados.length) return achados;
          return gql("SiteListPaginated", QUERY_SITES, v).then(function (d) {
            return (d.siteListPaginated && d.siteListPaginated.sites) || [];
          }).catch(function (e) { estado.ultimoErroSites = String(e && e.message || e).slice(0, 120); return []; });
        });
      }, Promise.resolve([]));
  buscaSites.then(function (sites) {
    // Nenhuma unidade é falha de leitura, nunca "UC sem cadastro".
    if (!sites.length) throw new Error(estado.ultimoErroSites || "SEM_UNIDADES");
    var campos = ["siteNumber", "contract", "contractAccount", "clientNumber", "id"];
    var porUc = ucs.map(function (uc) {
      var site = sites.find(function (s) { return campos.some(function (c) { return digitos(s[c]) === uc; }); });
      return { uc: uc, site: site || null };
    });
    var resultado = { sites: sites.length, contas: [], semSite: [], falhas: [], erroSites: estado.ultimoErroSites || null };
    var fila = porUc.filter(function (p) { if (!p.site) resultado.semSite.push(p.uc); return !!p.site; });
    return fila.reduce(function (anterior, p) {
      return anterior.then(function () {
        return gql("BillsHistory", QUERY_CONTAS, { input: { siteId: p.site.id } }).then(function (d) {
          ((d.billsHistory && d.billsHistory.bills) || []).forEach(function (b) {
            resultado.contas.push({ uc: p.uc, status: b.status, valor: b.value, referencia: b.referenceMonth, vencimento: b.dueDate });
          });
        }).catch(function (e) { resultado.falhas.push(String(e && e.message || e).slice(0, 80)); });
      });
    }, Promise.resolve()).then(function () {
      if (fila.length && resultado.falhas.length === fila.length) throw new Error(resultado.falhas[0]);
      estado.resultado = resultado;
    });
  }).catch(function (e) { estado.erro = String(e && e.message || e).slice(0, 120); });
  return "CONSULTANDO";
})(__ANDRADE_CONFIG__);

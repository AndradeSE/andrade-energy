export type OperacaoCemig = "chamado" | "rateio" | "leitura" | "portal";
const motivos = {
  chamado: "Há um chamado de falta de luz para conferir.",
  rateio: "O envio do rateio pelo portal precisa do acesso.",
  leitura: "Há uma leitura para conferir.",
  portal: "O acesso é necessário para as operações no portal.",
};

export function avisoAcessoCemig(empresa: string, usina: string, usuario: string, operacao: OperacaoCemig, agora = new Date()) {
  const dia = agora.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return {
    empresa_id: empresa, usuario_id: usuario, tipo: "CEMIG_ACESSO_AUSENTE",
    titulo: "Configure o acesso à Cemig",
    detalhe: motivos[operacao] + " Toque para salvar o acesso da usina.",
    rota: "/operacao/acesso-cemig?usinaId=" + encodeURIComponent(usina),
    chave_dedupe: ["cemig-acesso", empresa, usina, usuario, dia].join(":"),
  };
}

export function pendentes(usuarios: string[], consulta: { data: { usuario_id: string }[] | null; error: unknown }) {
  if (consulta.error || !consulta.data) return [];
  const salvos = new Set(consulta.data.map(item => item.usuario_id));
  return [...new Set(usuarios)].filter(id => id && !salvos.has(id));
}

export const papeisGerador = ["SUPERADMIN", "ADMIN_EMPRESA", "GESTOR"];

export function avisoFaltaEnergia(empresa: string, chamado: string, usuario: string, estado: "PENDENTE" | "CONFIRMADO") {
  const confirmado = estado === "CONFIRMADO";
  return {
    usuario_id: usuario, empresa_id: empresa,
    tipo: confirmado ? "FALTA_ENERGIA_CONFIRMADA" : "FALTA_ENERGIA_ABERTA",
    titulo: confirmado ? "Falta de luz registrada na Cemig" : "Novo chamado de falta de luz",
    detalhe: confirmado ? "Consulte o protocolo na unidade atendida." : "Confira a solicitação na fila da usina.",
    rota: confirmado ? "/estou-sem-luz" : "/operacao/falta-de-energia",
    chave_dedupe: ["falta-energia", empresa, chamado, estado, usuario].join(":"),
  };
}

export function varianteFaltaEnergia(tipo: string) {
  if (tipo === "FALTA_ENERGIA_ABERTA") return "gerador";
  if (tipo === "FALTA_ENERGIA_CONFIRMADA") return "consumidor";
  return null;
}

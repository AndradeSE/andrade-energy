import { Client, type ClientConfig } from "pg";

// Neon closes idle connections on compute suspend (57P01). Without an 'error' listener
// pg re-emits that as an unhandled event and Node exits, taking the whole API down.
// With it, the in-flight query rejects and each caller's own try/finally handles it.
export function criarClienteNeon(config: ClientConfig) {
  const client = new Client(config);
  client.on("error", erro => {
    console.warn("Conexão com o Neon encerrada pelo servidor.", { codigo: (erro as any)?.code ?? erro?.name ?? "Error" });
  });
  return client;
}

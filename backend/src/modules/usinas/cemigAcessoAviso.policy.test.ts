import test from "node:test";
import assert from "node:assert/strict";
import { avisoAcessoCemig, pendentes } from "./cemigAcessoAviso.policy";

test("avisa só quem não tem acesso na usina e ignora consulta indisponível", () => {
  assert.deepEqual(pendentes(["a","b","b"], {data:[{usuario_id:"a"}], error:null}), ["b"]);
  assert.deepEqual(pendentes(["a"], {data:null, error:"indisponível"}), []);
  assert.deepEqual(pendentes(["a"], {data:[], error:null}), ["a"]);
});
test("um aviso por usuário, empresa e usina no dia de Brasília, mesmo se o robô repetir a tarefa", () => {
  const agora = new Date("2026-12-17T02:59:59Z");
  const chave = avisoAcessoCemig("e","u","a","chamado",agora).chave_dedupe;
  for (const op of ["rateio","leitura","portal","chamado"] as const) {
    const msg = avisoAcessoCemig("e","u","a",op,agora);
    assert.equal(msg.chave_dedupe,chave);
    assert.equal(msg.rota,"/operacao/acesso-cemig?usinaId=u");
    assert.equal(msg.tipo,"CEMIG_ACESSO_AUSENTE");
  }
  for (const args of [["e","u","b"],["e","v","a"],["f","u","a"]])
    assert.notEqual(avisoAcessoCemig(args[0],args[1],args[2],"portal",agora).chave_dedupe,chave);
  assert.notEqual(avisoAcessoCemig("e","u","a","portal",new Date("2026-12-17T03:00:00Z")).chave_dedupe,chave);
});

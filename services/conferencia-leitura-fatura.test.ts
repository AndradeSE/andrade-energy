import assert from "node:assert/strict";
import test from "node:test";
import { conferirLeituraDaFatura } from "./conferencia-leitura-fatura";

const hoje = new Date("2026-12-11T15:00:00Z");
const base = () => ({
  dados: { uc: "0854652001898", cliente: "JOSE DA SILVA SOUZA", referencia: "DEZ/2026", vencimento: "28/12/2026", consumo: 420, valorTotal: 130, tarifaCheia: 0.95, energiaCompensada: 370 } as any,
  classificacao: "CONSUMIDORA", nomeArquivo: "conta.pdf", hoje,
  unidades: [{ numero: "854652001898", status: "ATIVA", tipo: "BENEFICIARIA", consumo_medio_kwh: 400, clientes: { nome: "José da Silva Souza" } }] as any[],
  faturas: [{ numero_instalacao: "854652001898", referencia: "11/2026", status: "PAGO", consumo_kwh: 410, energia_compensada: 360 }] as any[],
});
const confere = (mudar: (caso: ReturnType<typeof base>) => void = () => {}) => { const caso = base(); mudar(caso); return conferirLeituraDaFatura(caso); };

test("leitura igual ao cadastro e ao histórico dispensa confirmação", () => assert.deepEqual(confere(), { confere: true, divergencias: [] }));
test("sem fatura anterior usa o consumo médio do cadastro", () => assert.equal(confere(c => { c.faturas = []; }).confere, true));

const casos: [string, (caso: ReturnType<typeof base>) => void, RegExp][] = [
  ["foto", c => { c.nomeArquivo = "conta.jpg"; }, /foto/],
  ["UC de outra usina", c => { c.unidades = []; }, /não foi encontrada/],
  ["UC sem número", c => { c.dados.uc = ""; }, /não foi identificada/],
  ["UC inativa", c => { c.unidades[0].status = "PENDENTE"; }, /não está ativa/],
  ["UC geradora", c => { c.unidades[0].tipo = "GERADORA"; }, /geradora/],
  ["energia injetada", c => { c.classificacao = "POSSIVEL_GERADORA"; }, /injetada/],
  ["outro titular", c => { c.dados.cliente = "MARIA SOUZA"; }, /nome na conta/],
  ["titular não lido", c => { c.dados.cliente = ""; }, /nome na conta/],
  ["competência antiga", c => { c.dados.referencia = "SET/2026"; }, /competência não é/],
  ["competência ilegível", c => { c.dados.referencia = ""; }, /competência não é/],
  ["competência já faturada", c => { c.faturas[0].referencia = "12/2026"; }, /Já existe/],
  ["vencida", c => { c.dados.vencimento = "10/12/2026"; }, /vencimento/],
  ["vencimento inválido", c => { c.dados.vencimento = "31/02/2027"; }, /vencimento/],
  ["valor zerado", c => { c.dados.valorTotal = 0; }, /valor da concessionária/],
  ["valor absurdo", c => { c.dados.valorTotal = 13000; }, /alto demais/],
  ["tarifa não lida", c => { c.dados.tarifaCheia = 0; }, /tarifa/],
  ["compensação maior que o consumo", c => { c.dados.energiaCompensada = 900; }, /compensada/],
  ["compensação ausente", c => { c.dados.energiaCompensada = 0; }, /anterior mostrava/],
  ["consumo fora da média", c => { c.dados.consumo = 4200; }, /foge da média/],
  ["sem base de comparação", c => { c.faturas = []; c.unidades[0].consumo_medio_kwh = null; }, /histórico/],
  ["leitura vazia", c => { c.dados = undefined; }, /não foi identificada/],
];
for (const [nome, mudar, motivo] of casos) test(`pede confirmação: ${nome}`, () => {
  const resultado = confere(mudar);
  assert.equal(resultado.confere, false);
  assert.match(resultado.divergencias.join(" "), motivo);
});
test("virada do ano aceita a competência de dezembro em janeiro", () => assert.equal(confere(c => { c.hoje = new Date("2027-01-05T15:00:00Z"); c.dados.vencimento = "20/01/2027"; }).confere, true));
test("conta no nome do titular cadastrado na UC também confere", () => assert.equal(confere(c => { c.dados.cliente = "MARIA SOUZA LIMA"; c.unidades[0].titular = "Maria Souza Lima"; }).confere, true));

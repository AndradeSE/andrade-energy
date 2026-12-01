import { supabase } from '../../config/supabase';
import { abaterCreditosPagos, conferirSaldoQuitado, ordemCompetencia } from './creditosPagos.policy';

async function historicoDaUc(empresaId: string, unidadeId: string, numero: string, clienteId: string) {
  const { data, error } = await supabase.rpc('historico_creditos_pagos_uc', {
    p_empresa: empresaId, p_unidade: unidadeId, p_numero: numero, p_cliente: clienteId,
  });
  if (error) throw new Error('Não foi possível conferir os créditos já pagos desta UC. Atualize a estrutura do banco e tente novamente.');
  return data;
}
export async function conferirTransicaoParaCompensacao(empresaId: string, unidadeId: string, numero: string, clienteId: string) {
  const data = await historicoDaUc(empresaId, unidadeId, numero, clienteId);
  if (!data.faturas.some((f: any) => f.modalidade_faturamento === 'INJECAO' && !['RASCUNHO','CANCELADA','CANCELADO'].includes(f.status))) {
    throw new Error('Importe o histórico de injeção e confira os pagamentos desta UC antes de trocar para compensação. Não é seguro presumir que o saldo já foi pago.');
  }
  return conferirSaldoQuitado(data.faturas);
}
export async function consultarCreditosPagos(empresaId: string, unidadeId: string, numero: string, clienteId: string, energia: number, referencia?: string, saldoAtualCemig?: number) {
  const data = await historicoDaUc(empresaId, unidadeId, numero, clienteId);
  const saldoPago = conferirSaldoQuitado(data.faturas, referencia);
  if (!referencia || saldoPago === 0) return { versao: data.versao, ...abaterCreditosPagos(saldoPago, energia) };
  if (saldoAtualCemig == null || !Number.isFinite(saldoAtualCemig) || saldoAtualCemig < 0) {
    throw new Error('Confira o saldo final de geração na fatura da Cemig antes de abater créditos já pagos.');
  }
  const anteriores = (data.faturas as Array<{ referencia: string; status: string; saldo_atual: unknown }>)
    .filter(fatura => !['RASCUNHO', 'CANCELADA', 'CANCELADO', 'ESTORNADA', 'ESTORNADO'].includes(fatura.status))
    .sort((a, b) => ordemCompetencia(b.referencia) - ordemCompetencia(a.referencia));
  const saldoAnteriorCemig = Number(anteriores[0]?.saldo_atual ?? NaN);
  if (!Number.isFinite(saldoAnteriorCemig) || saldoAnteriorCemig < 0) {
    throw new Error('Confira o saldo anterior de geração antes de abater créditos já pagos.');
  }
  const reducao = Math.max(0, saldoAnteriorCemig - saldoAtualCemig);
  return { versao: data.versao, ...abaterCreditosPagos(saldoPago, energia, reducao) };
}

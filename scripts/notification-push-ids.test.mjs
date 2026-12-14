import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationReadIdsFromData } from '../utils/notificationPushIds.ts';

test('push do servidor marca o aviso nos dois formatos do sino', () => {
  assert.deepEqual(notificationReadIdsFromData({ notificacaoId: 'abc', url: '/' }), ['abc', 'app-abc']);
});
test('alerta local de fatura usa o mesmo ID do sino', () => {
  assert.deepEqual(notificationReadIdsFromData({ url: '/faturas/9', leituraId: '9' }), ['9']);
});
test('dados ausentes ou inválidos não marcam nada', () => {
  assert.deepEqual(notificationReadIdsFromData(undefined), []);
  assert.deepEqual(notificationReadIdsFromData({ url: '/financeiro' }), []);
  assert.deepEqual(notificationReadIdsFromData({ notificacaoId: '  ' }), []);
});

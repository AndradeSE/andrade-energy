# Correção de navegação da Solar no Gerador — 04/12/2026

Causa: o mapeamento antigo do módulo leituras apontava para /unidades, tanto na navegação determinística quanto na ação retornada pela ferramenta. Ambos agora apontam para /operacao/leituras da usina selecionada. A expressão isolada informar leitura é tratada como pedido de abertura. Mantidas seleção de usina, permissão de Operação e regras do Consumidor.

Validação: TypeScript e 72 testes aprovados (15 de navegação, 57 de ferramentas autenticadas), incluindo regressão para comando isolado, comando explícito, ausência de usina, permissão negada e ação da ferramenta.

Candidata Preview publicada: d91c71f6-4765-46cb-8b9d-67a85f5a8570, runtime 1.0.16-preview-gerador-pdf-print.
Conferência no S23: revisão ec5c3ef1 carregada; pedido digitado informar leitura no agente abriu diretamente Envio de leituras, com indicadores da usina. Evidência output/gen-command-result.png. Nenhuma leitura enviada ou configuração alterada.

A primeira tentativa de publicação de produção falhou no GraphQL do Expo antes da exportação; o script restaurou o histórico. Segunda tentativa em andamento, sem alteração de código ou dos arquivos nativos do plugin.

Produção confirmada: 88a9e464-e96a-4c1a-baa1-3a16442d21f6, Android 01a24056-2449-7d26-a098-6bddeb3435bd, canal production-gerador, runtime 1.0.16-production-gerador-pdf-print. Correção conferida por pedido digitado no Preview; voz real não repetida.

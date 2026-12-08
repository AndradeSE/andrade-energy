# Revisão do Consumidor — leitura

Comparação feita com eee60aab, que aprovou a leitura a partir da fatura de cadastro. Foram restaurados useJanelaAutoleitura e o degradê da Home que estavam ausentes no checkout atual. Preservada a janela de cinco dias até a leitura, conforme regra vigente. Testados quatro cenários de prazo, prioridade e associação por UC.

Diferenças revistas nos três arquivos protegidos: Home consulta leituras protocoladas e muda o texto; Header acrescenta medidor sem alterar troca compacta ou detalhes recolhidos; autoleitura conserva câmera e muda apenas a confirmação de registro. ContractAccessGate, EconomiaChart e faturas-anexadas permanecem com os hashes aprovados. TypeScript passou.

Esta revisão da base permite distribuir a candidata ao Preview; a promoção para clientes depende da conferência visual. Nenhum APK do Consumidor foi reconstruído.

Conferência visual no S23 em 03/12, 21:39: runtime 1.0.12-preview-consumidor-pdf, atualização 9bb11c2c-df7a-41b2-990a-aad6d56cce1b. UC fictícia 9990027112027: Home exibiu leitura de dezembro enviada; histórico exibiu protocolo de teste e estimativa R$ 58,12. Registro de homologação restaurado para RECEBIDA, sem protocolo ou estimativa, após a conferência. Evidências em capturas locais client-small.png e client-history-small.png. Produção mantém runtime instalado 1.0.14-production-consumidor-camera, conferido no APK do S23.

Conferência adicional do Gerador Preview em 03/12: âncora abaixo do saldo no indicador; card inferior somente envio; Autorizar e enviar abre diretamente Deseja acompanhar, teste cancelado sem envio. Fechamento de setembro exibiu 16.040 kWh gerados e 7.153 kWh estimados; novembro sem produção registrada em homologação.

Conferência final de rolagem com botões desabilitados no S23 (22:07): usina fictícia 2976baf3-c477-42ee-a710-99656093b4fa sem âncora, botões estáticos desabilitados. Seis gestos de rolagem, gravação de 25 segundos; frames examinados sem desaparecimento dos botões. Evidência visual disabled-scroll-final.jpg. Nenhuma configuração de acesso ou âncora foi alterada para esse teste.

Correção de divergência: Home e formulário usam situacaoLeitura compartilhada pelo hook. Revisado diff protegido: retirada consulta duplicada da Home; formulário recebe mesmo texto, aguarda consulta e bloqueia duplicação de leitura já protocolada na janela. Quatro testes de estado/janela passaram. Candidata Preview antes da promoção. Câmera, detalhes, troca UC e contratos preservados.

22:25 — S23 Preview 8384db40: Home e formulário mostraram exatamente Sua leitura de dezembro já foi enviada. O próximo período será mostrado quando a data estiver disponível. Verificado com registro fictício temporário; restaurado para RECEBIDA sem protocolo/estimativa. Formulário manteve câmera/arquivo e botão de registro desabilitado fora do prazo. Quatro testes de situação passaram.

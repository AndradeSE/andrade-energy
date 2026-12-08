# Leitura na Home e integração da Solar

O acesso da Home fica indisponível fora da janela, durante consulta do prazo/histórico e após protocolo no período. Histórico permanece no acesso rápido. O formulário mantém proteção de prazo no envio (com aviso em vez de botão opaco por data), inclusive para acesso direto ou mudança de data com a tela aberta.

Solar por texto e voz recebe o mesmo estado de prazo e protocolo. Fora do período encaminha ao histórico; durante o período abre o formulário da UC selecionada. O guia explica esse fluxo sem confundir registro com protocolo Cemig.

Validação: TypeScript sem erros; 60 testes de consultas autenticadas e situação de leitura, 26 de navegação, controles, política e sequências. Inclui navegação bloqueada fora da janela e histórico acessível. Não houve nova validação de voz real nem publicação desta alteração. Os hashes protegidos da Home e do formulário não foram atualizados: permanecem aguardando homologação visual no Preview.

Diff protegido revisto: Home acrescenta apenas o estado desativado ao botão existente; formulário retira somente o bloqueio visual por data e mantém validação no envio. Câmera, troca de UC, detalhes recolhidos e contratos preservados. Hashes desses dois arquivos revisados aprovados para distribuição da candidata interna, com trava de promoção output/ota-preview-review-required.flag.

Homologação no S23: candidata Preview 17cfffc0-1f73-46ac-9f65-257d18a84728, runtime 1.0.12-preview-consumidor-pdf. Home com prazo vencido 30/11 mostrou botão opaco e toque não abriu formulário. Histórico abriu pelo acesso rápido e mostrou leitura recebida sem inventar protocolo. Pedido real por texto à Solar "abra informar leitura" encaminhou ao histórico da UC 9990027112027. Evidências output/latest-home.png, output/home-disabled-tap.png, output/history-now.png e output/solar-answer.png. Sem alteração de dados ou envio Cemig. Voz real não repetida; caminhos de texto e voz compartilham resolveSafeNavigation, coberto nos testes. Promoção desta alteração visual liberada.

Produção publicada: grupo 848270d6-71ca-40dc-b51d-b8814f26a803, Android 01a23ef8-c97a-7b9a-a955-159bbe72b6ea, canal production-consumidor, runtime 1.0.14-production-consumidor-camera. Preview 17cfffc0-1f73-46ac-9f65-257d18a84728. Fontes de Home, formulário e agente sincronizadas e conferidas por hash entre os dois checkouts. Publicação web preservada como pendente por instrução de conta proprietária. Não se declara novo teste de voz real.

Conferência pós-publicação no Consumidor de produção do S23: abertura normal, Home de Maria Sueli exibindo leitura de dezembro enviada e botão desativado; histórico disponível no acesso rápido. Evidência output/production-final-home.png. Nenhuma leitura foi reenviada.

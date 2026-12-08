# Rateio e histórico de protocolos — 04/12/2026

Rateio: configuração e progresso passam a usar uma consulta única por competência; armazenamento local é lido em paralelo e sua falha não impede os dados do servidor. Removida espera artificial de 350 ms no saldo. Lista de competências usa cache de 30 segundos para reabertura sem refetch imediato. Não houve medição de tempo real no aparelho nesta alteração.

Acesso rápido: o atalho Envio de leituras já existia e foi incluído na migração das preferências salvas para usuários que personalizaram a Home.

Histórico: cada protocolo traz o nome do cliente cadastrado, apelido da UC quando informado, número, protocolo e estimativa Cemig. A lista tem rolagem aninhada, indicador visível e altura limitada a no máximo cinco itens, reduzida em telas menores. Consultas de histórico agrupadas em lotes de até quatro UCs, preservando filtro por usina, rural ativa e protocolo confirmado.

Validação: sete testes de resumo incluindo nome do cliente e apelido; TypeScript aprovado. Nenhum arquivo do plugin cemig-browser alterado. S23 não estava conectado ao ADB na conferência desta etapa; validação visual e medição de velocidade ainda pendentes.
Preview publicado: grupo 5ae36da5-0bf6-4ccb-bacb-f4a7e227eef2, Android 01a24084-21f9-7bfa-aa5d-698f5e0e3257, runtime 1.0.16-preview-gerador-pdf-print. Produção aguardando conferência visual no S23; trava de promoção em output/ota-preview-review-required.flag.

Correção adicional do carregamento: a tela mantém Loading animado montado durante as consultas de competências e configuração. RateioMensalCard recebe a configuração já carregada e inicializa o estado pronto; evita segunda consulta e segundo carregamento inicial. Mudanças de competência, erros e atualização explícita continuam tratados. TypeScript aprovado; sete testes do resumo de leituras continuam passando. S23 segue ausente no ADB; ainda sem conferência visual desta alteração.
Carregamento único publicado no Preview: a0ba9c18-fe7c-4492-8025-69c20398ef5d, Android 01a24098-212d-7acd-ab4b-a1cae48ef9b9. Promoção para produção ainda depende da conferência visual no S23.

# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

# Mobile release safeguards

- Before mobile release, read docs/mobile-release-baseline.md in branch codex/gerador-share-release-20261113. Do not reconstruct a release from an older consumer/production worktree.
- Run scripts/check-consumer-release.cjs with EXPO_PUBLIC_APP_VARIANT=consumidor before every Consumer OTA or APK. Never update baseline hashes just to bypass a failed check; review the diff against approved Preview behavior first.
- The six restored Consumer screens must remain in the embedded APK as well as OTA. Verify rural meter-reading action on Home, compact UC switch, collapsed details, and logo startup before promoting UI changes.
- Preserve legacy Consumer OTA runtimes until migration is confirmed. Validate project, channel, runtime, package, signing certificate, monotonically increasing versionCode and download hashes before publishing an APK update notice.

# Preview → produção: fluxo único (desde 18/12/2026)

Preview e produção rodam o mesmo código. Tudo entra primeiro no Preview, é testado e só então vai para produção, com o mesmo commit. Siga estas regras em toda tarefa, inclusive nas pequenas.

## Antes de começar
- Rode `git fetch` e parta sempre do branch remoto atual, nunca de uma cópia local antiga.
- Outras frentes (outros Claudes, outras conversas) publicam no mesmo dia. Se alguém publicou depois do seu ponto de partida, junte esse trabalho antes de publicar, senão você apaga o que ele publicou.

## Apps (Gerador e Consumidor)
- Parta do commit da última OTA do Preview daquele app. Hoje as bases são `claude/abertura-carregamento-gerador` e `claude/abertura-carregamento-consumidor`. `scripts/publish-ota.ps1 -DryRun` mostra o commit e o runtime de cada canal.
- Publique somente com `scripts/publish-ota.ps1 -Variant <gerador|consumidor> -Audience <internal|clients> -Message "..."`. Não rode `eas update` direto. O script recusa:
  - produção (`clients`) com commit diferente da última OTA do Preview;
  - Preview (`internal`) com código que não contém a última OTA de produção;
  - runtime diferente do canal (só passa com `ANDRADE_ALLOW_NEW_RUNTIME=1`, quando há APK novo);
  - pasta com alterações não commitadas ou commit que não está no GitHub.
- O script sempre usa `--clear-cache`. Com o cache do Metro velho, o modo escuro some (só a faixa da barra fica preta). O `metro.config.js` também invalida o cache quando `babel.config.js` ou `mobile-theme.cjs` mudam. Não remova isso.
- O Preview usa somente `https://andrade-energy-api-hml.onrender.com/api`, sem contingência (`config/environment.ts`, `config/contingency-policy.ts`, `config/api.ts`). Não aponte o Preview para homologacao ou para as reservas.

## Servidor (backend)
- O servidor do Preview é o `andrade-energy-api-hml` (Render, conta andradeenergyhomologacao@hotmail.com). Ele faz deploy do branch `claude/project-thread-o4192s-servidor`, que tem o mesmo código da produção (`codex/render-reserva-producao-20261024`).
- Toda mudança de servidor entra primeiro em `claude/project-thread-o4192s-servidor`. Depois do teste no Preview, a produção é atualizada por avanço rápido, sem force:
  `git push origin claude/project-thread-o4192s-servidor:codex/render-reserva-producao-20261024`
  Se o Git recusar, a produção tem algo que o Preview não tem: traga para o Preview primeiro.
- Não faça commit direto na produção, nem para correção urgente. Não crie versões "-preview" e "-prod" da mesma mudança: o código é um só, e o ambiente vem das variáveis (SUPABASE_URL de homologação = Preview).
- `codex/hml-push-leitura-20261210` está aposentado: não use e não faça merge dele.
- Migração nova vai primeiro para o Supabase de homologação (qqhcjieymypowunkixmk) e depois para a produção.

## Portal web
- A produção publica sozinha a partir de `claude/project-thread-xy0ci2`. Teste antes no portal Preview (`npx wrangler deploy --env preview` em `portal-web`).

# Gerador 45 — consulta da fila

Correção nativa: antes de reservar uma leitura, IOException, HTTP 408/429 e HTTP 5xx tentam localizar o executor ativo. Se a consulta continuar indisponível no envio automático, WorkManager recebe Result.retry sem notificação ao cliente/gerador. Falhas após reserva não entram nessa repetição; preservados avisos de autenticação e de resultado incerto. CAPTCHA permanece na mesma sessão para intervenção humana.

Fonte do worker recomposta da versão compilável usada na build 44, com correção de consulta aplicada. Prebuild executado antes do Gradle; hash do plugin comparado com fonte copiada no Android. Build Release arm64 concluída, versionCode 45, runtime 1.0.16-production-gerador-pdf-print e canal production-gerador. Certificado SHA256 ec3ae37939b37df83f728535a37109915ef94379e026d57a13d8bfdf6c855c70. APK SHA256 fdabf5efb6071d3d8a5203fd30613883a8e281a7ccebb9da9b5cb2b8638f8d9d. Instalação e abertura no S23 conferidas.

26 testes automatizados de fluxo/retorno/configuração/situação de leitura passaram. Não foi provocado envio de leitura ou novo rateio real durante esta compilação. Não houve teste de indisponibilidade forçada na API de produção.

Publicação concluída: download público de 84.896.162 bytes conferido com SHA256 esperado; aviso com.andradese.energy.gerador.json retorna build 45 e MD5 d361d1f4adb189db80b8bd244664a7b4. Instalador local removido após validação, e asset anterior da build 44 removido depois da troca.

Preview: compilado e instalado versionCode 45, pacote com.andradese.energy.gerador.preview, runtime 1.0.16-preview-gerador-pdf-print, canal preview-gerador, certificado 963267fe519bf26b6bbb988aa92a290a96abbaac034dd843746936155def7b5e. APK SHA256 7d03f3bf2ea1f94f186df30f3e7220a726b846159c00e89101debdcdcf5860c3. Autolinking regenerado para impedir referência ao pacote de produção ao alternar variantes.

Publicação Preview concluída: download público 164.466.608 bytes e SHA256 7d03f3bf2ea1f94f186df30f3e7220a726b846159c00e89101debdcdcf5860c3 conferidos. Aviso com.andradese.energy.gerador.preview.json publicado para build 45. Instaladores temporários removidos. Liberados 394.756.413 bytes em pacotes antigos de publicação durante a compilação.

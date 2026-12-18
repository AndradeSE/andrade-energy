param(
  [Parameter(Mandatory=$true)][ValidateSet('gerador','consumidor')][string]$Variant,
  [Parameter(Mandatory=$true)][string]$Message,
  [ValidateSet('internal','clients')][string]$Audience = 'internal',
  [switch]$DryRun
)
# Fluxo único Preview -> produção (docs/SINCRONIA_PREVIEW_PRODUCAO.md):
# - internal publica no Preview e exige que o commit contenha a última OTA de produção;
# - clients só publica o MESMO commit que já está no Preview, com a árvore limpa;
# - o runtime gerado precisa ser o mesmo da última OTA do canal (os APKs instalados);
# - o cache do Metro é sempre apagado (o tema escuro depende de um plugin Babel).
$ErrorActionPreference = 'Stop'
$previous = @{}
$apiUrl = if ($Audience -eq 'clients') {
  'https://andrade-energy-api-vda.onrender.com/api'
} else {
  'https://andrade-energy-api-hml.onrender.com/api'
}
$values = @{
  EXPO_PUBLIC_APP_ENV = $(if ($Audience -eq 'clients') { 'production' } else { 'preview' })
  EXPO_PUBLIC_APP_VARIANT = $Variant
  EXPO_PUBLIC_API_URL = $apiUrl
  EXPO_PUBLIC_CONTINGENCY_ENABLED = '1'
  CI = '1'
  EAS_SKIP_AUTO_FINGERPRINT = '1'
  NODE_OPTIONS = (($env:NODE_OPTIONS + ' --dns-result-order=ipv4first').Trim())
}
# Flags nativas decidem o runtime. Padrões = APKs atuais:
# Gerador produção 74 (1.0.72-production-gerador-atendimento), Gerador Preview 69 (1.0.68-preview-gerador-atendimento),
# Consumidor produção (1.0.14-production-consumidor-camera), Consumidor Preview (1.0.0-falta-energia-consumidor).
$nativeDefaults = @{}
if ($Variant -eq 'gerador') {
  $nativeDefaults = if ($Audience -eq 'clients') {
    @{ ANDRADE_ANDROID_UNIVERSAL='1'; EXPO_PUBLIC_DISABLE_LOCAL_MODEL='1'; EXPO_PUBLIC_ENABLE_GEMINI_LIVE='1'; ANDRADE_NATIVE_REFRESH_FIXED='1'; ANDRADE_NATIVE_CEMIG_BROWSER='1'; ANDRADE_CEMIG_AUTOMATION_PRODUCTION='1'; ANDRADE_GENERATOR_SHARE_BUILD='1'; ANDRADE_PDF_PRINT_BUILD='1'; ANDRADE_CEMIG_LOGIN_BUILD='1'; ANDRADE_ATENDIMENTO_PRODUCAO='1' }
  } else {
    @{ ANDRADE_NATIVE_REFRESH_FIXED='1'; ANDRADE_NATIVE_CEMIG_BROWSER='1'; ANDRADE_CEMIG_AUTOMATION_PREVIEW='1'; ANDRADE_PREVIEW_ATENDIMENTO='1' }
  }
} elseif ($Audience -eq 'clients') {
  $nativeDefaults = @{ ANDRADE_CONSUMER_CAMERA_BUILD='1' }
} else {
  $nativeDefaults = @{ ANDRADE_CONSUMER_OUTAGE_PREVIEW='1' }
}
foreach ($key in $nativeDefaults.Keys) {
  if ([string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($key, 'Process'))) { $values[$key] = $nativeDefaults[$key] }
}
foreach ($key in $values.Keys) {
  $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
  [Environment]::SetEnvironmentVariable($key, $values[$key], 'Process')
}

function Get-LatestUpdate([string]$branch) {
  $ErrorActionPreference = "Continue"
  $list = (npx.cmd eas-cli@22.2.0 update:list --branch $branch --limit 1 --json --non-interactive 2>$null | Out-String) | ConvertFrom-Json
  $group = @($list.currentPage)[0].group
  if (-not $group) { return $null }
  $view = (npx.cmd eas-cli@22.2.0 update:view $group --json 2>$null | Out-String) | ConvertFrom-Json
  return @($view)[0]
}

function Get-ExportRuntime {
  $ErrorActionPreference = "Continue"
  return ((npx.cmd expo config --json --type public 2>$null | Out-String) | ConvertFrom-Json).runtimeVersion
}

Push-Location (Split-Path $PSScriptRoot -Parent)
$historyPath = Join-Path (Get-Location) 'config/ota-release-history.json'
$historyBefore = [System.IO.File]::ReadAllText($historyPath)
$published = $false
try {
  node.exe scripts/check-consumer-release.cjs
  if ($LASTEXITCODE -ne 0) { throw "Base do Consumidor divergente; OTA bloqueada." }
  $channel = if ($Audience -eq 'clients') { "production-$Variant" } else { "preview-$Variant" }
  $easEnvironment = if ($Audience -eq 'clients') { 'production' } else { 'preview' }
  if ($Audience -eq 'clients' -and $env:CONFIRM_CLIENT_OTA -ne 'SIM') {
    throw 'OTA para clientes bloqueada. Defina CONFIRM_CLIENT_OTA=SIM somente depois de homologar a versão interna.'
  }
  if ($Audience -eq 'clients' -and (Test-Path -LiteralPath 'output/ota-preview-review-required.flag')) {
    throw 'Publicação em produção aguardando conferência do Preview.'
  }

  # Sincronia Preview <-> produção.
  $head = (git rev-parse HEAD).Trim()
  if (git status --porcelain --untracked-files=no -- . ':!config/ota-release-history.json') { throw 'Há alterações sem commit. Publique só commits enviados ao GitHub.' }
  git fetch --quiet origin
  if (-not (git branch -r --contains $head)) { throw "O commit $head não está no GitHub. Faça push antes de publicar." }
  $production = Get-LatestUpdate "production-$Variant"
  $preview = Get-LatestUpdate "preview-$Variant"
  if ($Audience -eq 'clients') {
    if (-not $preview -or $preview.gitCommitHash -ne $head) {
      throw "Produção só recebe o mesmo commit da última OTA do Preview ($($preview.gitCommitHash)). Publique $head no Preview e teste antes."
    }
  } elseif ($production -and $production.gitCommitHash) {
    git merge-base --is-ancestor $production.gitCommitHash $head 2>$null
    if ($LASTEXITCODE -ne 0) {
      throw "Este commit não contém a última OTA de produção ($($production.gitCommitHash)). Faça merge dela antes, para o Preview não ficar atrás."
    }
  }
  $runtime = Get-ExportRuntime
  $current = if ($Audience -eq 'clients') { $production } else { $preview }
  if ($current -and $current.runtimeVersion -ne $runtime -and $env:ANDRADE_ALLOW_NEW_RUNTIME -ne '1') {
    throw "Runtime gerado ($runtime) difere do runtime do canal ($($current.runtimeVersion)); os aparelhos não receberiam esta OTA. Ajuste as flags nativas ou defina ANDRADE_ALLOW_NEW_RUNTIME=1 junto com um APK novo."
  }

  if ($DryRun) { Write-Host "Conferência OK: $channel, runtime $runtime, commit $head. Nada foi publicado."; return }
  node.exe scripts/record-ota-release.cjs $Variant $Audience $Message
  if ($LASTEXITCODE -ne 0) { throw 'Não foi possível registrar o histórico desta publicação.' }
  npx.cmd eas-cli@22.2.0 update --channel $channel --environment $easEnvironment --platform android --clear-cache --message $Message
  if ($LASTEXITCODE -ne 0) { throw "OTA $Variant não confirmada pelo Expo (exit $LASTEXITCODE)." }
  $published = $true
} finally {
  if (-not $published) { [System.IO.File]::WriteAllText($historyPath, $historyBefore, [System.Text.UTF8Encoding]::new($false)) }
  Pop-Location
  foreach ($key in $previous.Keys) {
    [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
  }
}

param(
  [Parameter(Mandatory=$true)][ValidateSet('gerador','consumidor')][string]$Variant,
  [Parameter(Mandatory=$true)][string]$Message,
  [ValidateSet('internal','clients')][string]$Audience = 'internal'
)
$ErrorActionPreference = 'Stop'
$previous = @{}
$apiUrl = if ($Audience -eq 'clients') {
  'https://andrade-energy-api-vda.onrender.com/api'
} else {
  'https://andrade-energy-api-homologacao.onrender.com/api'
}
$values = @{
  EXPO_PUBLIC_APP_ENV = $(if ($Audience -eq 'clients') { 'production' } else { 'preview' })
  EXPO_PUBLIC_APP_VARIANT = $Variant
  EXPO_PUBLIC_API_URL = $apiUrl
  EXPO_PUBLIC_CONTINGENCY_ENABLED = '1'
  CI = '1'
  NODE_OPTIONS = (($env:NODE_OPTIONS + ' --dns-result-order=ipv4first').Trim())
}
# Native Gerador flags decide the runtime and the Cemig features in the exported config.
# Defaults match the current builds (1.0.16); callers that target older runtimes set their own.
if ($Variant -eq 'gerador') {
  $nativeDefaults = if ($Audience -eq 'clients') {
    @{ ANDRADE_ANDROID_UNIVERSAL='1'; EXPO_PUBLIC_DISABLE_LOCAL_MODEL='1'; EXPO_PUBLIC_ENABLE_GEMINI_LIVE='1'; ANDRADE_NATIVE_REFRESH_FIXED='1'; ANDRADE_NATIVE_CEMIG_BROWSER='1'; ANDRADE_CEMIG_AUTOMATION_PRODUCTION='1'; ANDRADE_GENERATOR_SHARE_BUILD='1'; ANDRADE_PDF_PRINT_BUILD='1'; ANDRADE_CEMIG_LOGIN_BUILD='1' }
  } else {
    @{ ANDRADE_NATIVE_REFRESH_FIXED='1'; ANDRADE_NATIVE_CEMIG_BROWSER='1'; ANDRADE_CEMIG_AUTOMATION_PREVIEW='1' }
  }
  foreach ($key in $nativeDefaults.Keys) {
    if ([string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($key, 'Process'))) { $values[$key] = $nativeDefaults[$key] }
  }
}
# Production Consumidor builds run 1.0.14-production-consumidor-camera; without this flag
# the export falls back to the legacy 1.0.0 runtime. Set ANDRADE_CONSUMER_CAMERA_BUILD=0 to target legacy.
if ($Variant -eq 'consumidor' -and $Audience -eq 'clients' -and [string]::IsNullOrEmpty($env:ANDRADE_CONSUMER_CAMERA_BUILD)) {
  $values['ANDRADE_CONSUMER_CAMERA_BUILD'] = '1'
}
foreach ($key in $values.Keys) {
  $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
  [Environment]::SetEnvironmentVariable($key, $values[$key], 'Process')
}
Push-Location (Split-Path $PSScriptRoot -Parent)
$historyPath = Join-Path (Get-Location) 'config/ota-release-history.json'
$historyBefore = [System.IO.File]::ReadAllText($historyPath)
$published = $false
try {
  node.exe scripts/check-consumer-release.cjs
  if ($LASTEXITCODE -ne 0) { throw "Base do Consumidor divergente; OTA bloqueada." }
  # Always export again: never send a stale bundle from the other variant.
  # IPv4 preference is process-local; keep TLS validation and Windows networking unchanged.
  # O EAS CLI atual já respeita CI=1 e não aceita mais --non-interactive.
  $channel = if ($Audience -eq 'clients') { "production-$Variant" } else { "preview-$Variant" }
  $easEnvironment = if ($Audience -eq 'clients') { 'production' } else { 'preview' }
  if ($Audience -eq 'clients' -and $env:CONFIRM_CLIENT_OTA -ne 'SIM') {
    throw 'OTA para clientes bloqueada. Defina CONFIRM_CLIENT_OTA=SIM somente depois de homologar a versão interna.'
  }
  if ($Audience -eq 'clients' -and (Test-Path -LiteralPath 'output/ota-preview-review-required.flag')) {
    throw 'Publicação em produção aguardando conferência do Preview.'
  }
  node.exe scripts/record-ota-release.cjs $Variant $Audience $Message
  if ($LASTEXITCODE -ne 0) { throw 'Não foi possível registrar o histórico desta publicação.' }
  npx.cmd eas-cli@22.2.0 update --channel $channel --environment $easEnvironment --platform android --message $Message
  if ($LASTEXITCODE -ne 0) { throw "OTA $Variant não confirmada pelo Expo (exit $LASTEXITCODE)." }
  $published = $true
} finally {
  if (-not $published) { [System.IO.File]::WriteAllText($historyPath, $historyBefore, [System.Text.UTF8Encoding]::new($false)) }
  Pop-Location
  foreach ($key in $previous.Keys) {
    [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
  }
}

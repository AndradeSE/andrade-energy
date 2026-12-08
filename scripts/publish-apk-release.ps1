param(
  [Parameter(Mandatory=$true)][ValidateSet('gerador','consumidor')][string]$Variant,
  [Parameter(Mandatory=$true)][string]$ApkPath,
  [Parameter(Mandatory=$true)][string]$ExpectedSha256,
  [ValidateSet('production','preview')][string]$Environment='production'
)
$ErrorActionPreference = 'Stop'
$apk = Get-Item -LiteralPath $ApkPath
$hash = (Get-FileHash -LiteralPath $apk.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
if ($hash -ne $ExpectedSha256.ToLowerInvariant()) { throw 'SHA256 diferente do APK validado.' }
$env:GIT_TERMINAL_PROMPT = '0'
$fields = @{}
foreach ($line in ("protocol=https`nhost=github.com`n`n" | git credential fill)) {
  $parts = $line -split '=',2
  if ($parts.Length -eq 2) { $fields[$parts[0]] = $parts[1] }
}
if (-not $fields['password']) { throw 'Credencial GitHub indisponível.' }
$headers = @{ Authorization = 'Bearer ' + $fields['password']; 'User-Agent'='AndradeEnergy-release'; Accept='application/vnd.github+json' }
try {
  $api = 'https://api.github.com/repos/AndradeSE/andrade-energy'
  $release = Invoke-RestMethod "$api/releases/tags/apps-2026-08-27" -Headers $headers
  $name = if($Environment -eq 'preview'){"andrade-energy-$Variant-preview.apk"}else{"andrade-energy-$Variant.apk"}
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $pending = "pending-$stamp-$name"
  $uploadUrl = ($release.upload_url -replace '\{.*$', '') + '?name=' + $pending
  $uploadResponse = & curl.exe -4 --fail --silent --show-error --connect-timeout 15 --max-time 180 -X POST -H ("Authorization: Bearer " + $fields['password']) -H 'Content-Type: application/vnd.android.package-archive' -H 'User-Agent: AndradeEnergy-release' --data-binary ("@" + $apk.FullName) $uploadUrl
  if ($LASTEXITCODE -ne 0) { throw 'Upload falhou; link original preservado.' }
  $uploaded = $uploadResponse | ConvertFrom-Json
  if ($uploaded.size -ne $apk.Length -or $uploaded.digest -ne "sha256:$hash") {
    throw 'Upload não confirmado por tamanho e SHA256. Link original preservado.'
  }
  $old = $release.assets | Where-Object name -eq $name
  if ($old) {
    Invoke-RestMethod "$api/releases/assets/$($old.id)" -Method Patch -Headers $headers -ContentType 'application/json' -Body (@{name="backup-$stamp-$name"} | ConvertTo-Json) | Out-Null
  }
  try {
    $published = Invoke-RestMethod "$api/releases/assets/$($uploaded.id)" -Method Patch -Headers $headers -ContentType 'application/json' -Body (@{name=$name} | ConvertTo-Json)
  } catch {
    if ($old) {
      Invoke-RestMethod "$api/releases/assets/$($old.id)" -Method Patch -Headers $headers -ContentType 'application/json' -Body (@{name=$name} | ConvertTo-Json) | Out-Null
    }
    throw
  }
  $published | Select-Object name,size,digest,browser_download_url,updated_at | ConvertTo-Json
  # Check the public download itself before announcing it to installed apps.
  $downloadCheck = Join-Path ([IO.Path]::GetTempPath()) ("andrade-release-check-" + [guid]::NewGuid().ToString() + '.apk')
  try {
    $httpStatus = & curl.exe -4 -L --fail --silent --show-error --connect-timeout 15 --max-time 180 --output $downloadCheck --write-out '%{http_code}' $published.browser_download_url
    if ($LASTEXITCODE -ne 0) { throw 'Falha no download publico; aviso nao publicado.' }
    if ($httpStatus -ne '200' -or (Get-Item -LiteralPath $downloadCheck).Length -ne $apk.Length -or
        (Get-FileHash -LiteralPath $downloadCheck -Algorithm SHA256).Hash.ToLowerInvariant() -ne $hash) {
      throw 'Download publico nao corresponde ao APK validado. Aviso nao publicado.'
    }
    & "$PSScriptRoot/publish-native-apk-notice.ps1" -ApkPath $apk.FullName
  } finally {
    Remove-Item -LiteralPath $downloadCheck -ErrorAction SilentlyContinue
  }
  # Keep the old installer only until both the new asset and its notice are valid.
  if ($old) {
    Invoke-RestMethod "$api/releases/assets/$($old.id)" -Method Delete -Headers $headers | Out-Null
    Write-Output "Instalador anterior removido apos confirmar a nova publicacao."
  }
} finally {
  $headers.Clear()
  $fields.Clear()
}

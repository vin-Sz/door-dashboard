# Uploads private/config.json as the PRIVATE_CONFIG secret and redeploys.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$file = Join-Path $root 'private\config.json'
$raw = Get-Content -Raw -Encoding UTF8 -Path $file
$OutputEncoding = New-Object System.Text.UTF8Encoding $false   # else Windows PowerShell pipes emoji and dashes to gh as "?"
if ([string]::IsNullOrWhiteSpace($raw)) { throw "$file is empty." }
$null = $raw | ConvertFrom-Json   # stops here if the JSON is broken
Push-Location $root   # gh takes the repository from the current folder
try {
  $raw | gh secret set PRIVATE_CONFIG
  if ($LASTEXITCODE) { throw 'gh secret set failed. Nothing was uploaded or deployed.' }
  gh workflow run deploy.yml
  if ($LASTEXITCODE) { throw 'The config is uploaded, but gh could not start the deploy.' }
} finally { Pop-Location }
Write-Host 'Config uploaded. The dashboard updates within about 10 minutes.' -ForegroundColor Green

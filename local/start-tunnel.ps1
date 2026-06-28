# start-tunnel.ps1 — bridge your local Hermes to the cloud.
# 1) starts the secret-guard proxy (enforces x-drift-secret)
# 2) opens a Cloudflare quick tunnel pointing at the guard
#
# Set HERMES_SECRET first (same value you put in Vercel env):
#   $env:HERMES_SECRET = "your-long-random-secret"
#   .\local\start-tunnel.ps1
#
# Copy the printed https URL and set HERMES_URL=<that-url>/v1 in Vercel.
# Requires cloudflared:  winget install --id Cloudflare.cloudflared

$ErrorActionPreference = "Stop"

if (-not $env:HERMES_SECRET) {
  Write-Warning "HERMES_SECRET not set — the tunnel will be UNGUARDED (anyone with the URL can use your model)."
}

$repo = Split-Path -Parent $PSScriptRoot
$guard = Start-Process node -ArgumentList "`"$repo\local\guard.mjs`"" -PassThru -NoNewWindow
Write-Host "guard pid $($guard.Id)  :8650 -> 127.0.0.1:8642"
Start-Sleep -Seconds 1

try {
  cloudflared tunnel --url http://127.0.0.1:8650
} finally {
  Write-Host "stopping guard ($($guard.Id))..."
  Stop-Process -Id $guard.Id -ErrorAction SilentlyContinue
}

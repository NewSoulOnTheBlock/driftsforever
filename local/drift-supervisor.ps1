# drift-supervisor.ps1 - durable public-brain bridge for driftsforever
# ------------------------------------------------------------------
# Runs at logon (via Scheduled Task). Self-heals the whole chain:
#   1. ensure the HARDENED drift gateway is up on :8643
#   2. start a cloudflared quick-tunnel, capture the fresh URL
#   3. if the URL changed, push HERMES_URL=<url>/v1 into Vercel prod
#      and trigger a redeploy so the live site picks up the new brain
#   4. health-check the live /api/chat until it glows
#
# Why: trycloudflare quick-tunnels are EPHEMERAL - the hostname rotates
# every time cloudflared restarts (reboot/sleep/crash). Without this, the
# site goes "dark" after every reboot. This script makes the rotation
# invisible by re-syncing the new URL into Vercel automatically.
#
# Manual run:  powershell -ExecutionPolicy Bypass -File local\drift-supervisor.ps1
# Logs:        local\supervisor.log   (and .tmpcheck\tunnel.log for cloudflared)

$ErrorActionPreference = "Stop"
$repo      = Split-Path -Parent $PSScriptRoot
$tmp       = Join-Path $repo ".tmpcheck"
$logFile   = Join-Path $repo "local\supervisor.log"
$tunLog    = Join-Path $tmp  "tunnel.log"
$urlFile   = Join-Path $tmp  "tunnel_url.txt"
$gwPort    = 8643
$drftProfile = "drift"
$site      = "https://driftsforever.vercel.app"
$hermesExe = "C:\Users\roota\AppData\Local\hermes\hermes-agent\venv\Scripts\hermes.exe"

New-Item -ItemType Directory -Force -Path $tmp | Out-Null

function Log($msg) {
  $line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $msg
  Write-Host $line
  Add-Content -Path $logFile -Value $line
}

function Port-Up([int]$port) {
  try { return (Test-NetConnection -ComputerName 127.0.0.1 -Port $port -WarningAction SilentlyContinue).TcpTestSucceeded }
  catch { return $false }
}

Log "=== drift supervisor starting ==="

# ---- 1. ensure the hardened gateway is up -------------------------------
if (Port-Up $gwPort) {
  Log "gateway :$gwPort already UP"
} else {
  Log "gateway :$gwPort DOWN - starting hermes --profile $drftProfile gateway run --replace"
  Start-Process -FilePath $hermesExe `
    -ArgumentList "--profile", $drftProfile, "gateway", "run", "--replace" `
    -WindowStyle Hidden
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 2
    if (Port-Up $gwPort) { break }
  }
  if (Port-Up $gwPort) { Log "gateway :$gwPort came UP" }
  else { Log "ERROR: gateway did not bind :$gwPort after 60s"; exit 1 }
}

# ---- 2. (re)start the tunnel, capture fresh URL -------------------------
# VERIFIED kill: Stop-Process can return before the process is gone, and a
# surviving cloudflared keeps a lock on the shared logfile -> Remove-Item
# silently fails -> the URL grep reads a STALE url. So poll until zero remain.
$prevUrl = if (Test-Path $urlFile) { (Get-Content $urlFile -Raw).Trim() } else { "" }
Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
$killed = $false
for ($i = 0; $i -lt 20; $i++) {
  if (-not (Get-Process cloudflared -ErrorAction SilentlyContinue)) { $killed = $true; break }
  Start-Sleep -Milliseconds 500
}
if ($killed) { Log "all prior cloudflared reaped" }
else { Log "WARN: a cloudflared survived Stop-Process after 10s; using a unique logfile anyway" }

# Per-run UNIQUE logfile so the grep can NEVER read a previous run's URL even
# if an orphan lingers. (Keeps $tunLog as the 'latest' copy for humans too.)
$runLog = Join-Path $tmp ("tunnel_{0}.log" -f (Get-Date -Format "yyyyMMdd_HHmmss"))

Log "starting cloudflared quick-tunnel -> 127.0.0.1:$gwPort"
Start-Process -FilePath "cloudflared" `
  -ArgumentList "tunnel", "--url", "http://127.0.0.1:$gwPort", "--no-autoupdate", "--logfile", $runLog, "--loglevel", "info" `
  -WindowStyle Hidden

$newUrl = ""
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 1
  if (Test-Path $runLog) {
    $m = Select-String -Path $runLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($m) { $newUrl = $m.Matches[0].Value; break }
  }
}
if (-not $newUrl) { Log "ERROR: no tunnel URL after 40s"; exit 1 }
Copy-Item $runLog $tunLog -Force -ErrorAction SilentlyContinue
Set-Content -Path $urlFile -Value $newUrl
Log "tunnel URL: $newUrl  (prev: $prevUrl)"

# ---- 3. if the URL changed, sync HERMES_URL into Vercel + redeploy ------
if ($newUrl -eq $prevUrl) {
  Log "URL unchanged - Vercel already points here, no env update needed"
} else {
  Log "URL CHANGED - updating HERMES_URL in Vercel prod and redeploying"
  Push-Location $repo
  # The vercel CLI writes its version banner to STDERR. Under
  # $ErrorActionPreference='Stop' + 2>&1, PowerShell treats that native
  # stderr as a terminating NativeCommandError. So drop to 'Continue' for
  # this block and gate success on $LASTEXITCODE, not on stderr presence.
  $savedEAP = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    # remove old (ok if it doesn't exist), then add fresh value via stdin
    & vercel env rm HERMES_URL production -y 2>$null
    "$newUrl/v1" | & vercel env add HERMES_URL production 2>$null
    if ($LASTEXITCODE -ne 0) { Log "WARN: 'env add' exit=$LASTEXITCODE (may already exist); continuing" }
    Log "HERMES_URL set to $newUrl/v1"
    # redeploy prod so serverless funcs pick up the new env
    $deployOut = & vercel deploy --prod --yes 2>&1
    $deployExit = $LASTEXITCODE
    $deployLast = ($deployOut | Select-Object -Last 1)
    if ($deployExit -eq 0) { Log "redeploy OK: $deployLast" }
    else { Log "ERROR: redeploy exit=$deployExit : $deployLast" }
  } catch {
    Log "ERROR during Vercel sync: $_"
  } finally {
    $ErrorActionPreference = $savedEAP
    Pop-Location
  }
}

# ---- 4. health-check the live chat path until it glows ------------------
Log "verifying live /api/chat ..."
$glowing = $false
for ($i = 0; $i -lt 10; $i++) {
  try {
    $body = @{ sessionId = "supervisor-$(Get-Date -Format yyyyMMddHHmmss)"; message = "supervisor heartbeat" } | ConvertTo-Json
    $resp = Invoke-WebRequest -Uri "$site/api/chat" -Method POST -ContentType "application/json" -Body $body -TimeoutSec 30 -UseBasicParsing
    $state = $resp.Headers["x-drift-state"]
    if ($state -eq "glowing") { $glowing = $true; Log "LIVE: x-drift-state=glowing - Drift is public"; break }
    else { Log "live state=$state (attempt $($i+1)) - waiting for propagation"; Start-Sleep -Seconds 6 }
  } catch {
    Log "live check attempt $($i+1) failed: $($_.Exception.Message); retrying"
    Start-Sleep -Seconds 6
  }
}
if (-not $glowing) { Log "WARN: site not glowing yet - tunnel+gateway are up; redeploy may still be propagating" }

Log "=== supervisor pass complete ==="

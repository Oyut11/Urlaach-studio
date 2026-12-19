$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Host.UI.RawUI.WindowTitle = "Urlaach Studio"

$Port = if ($env:PORT) { $env:PORT.Trim() } else { "3000" }
$Url = "http://localhost:$Port"
$HealthUrl = "http://127.0.0.1:$Port/api/studio-state"

function Test-StudioReady {
  try {
    $res = Invoke-WebRequest -Uri $HealthUrl -Method Get -TimeoutSec 2 -UseBasicParsing -ErrorAction Stop
    return ($res.StatusCode -ge 200 -and $res.StatusCode -lt 500)
  } catch {
    return $false
  }
}

Write-Host ""
Write-Host "  =========================================" -ForegroundColor DarkYellow
Write-Host "   Urlaach Studio - Unified Local Server   " -ForegroundColor Yellow
Write-Host "  =========================================" -ForegroundColor DarkYellow
Write-Host ""

# 1. If already running, just open the browser and exit cleanly.
if (Test-StudioReady) {
  Write-Host "  [ok] Urlaach Studio is already running at $Url" -ForegroundColor Cyan
  Start-Process $Url
  exit 0
}

# 2. Check core prerequisites.
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "  [error] Node.js is not installed or not on PATH." -ForegroundColor Red
  Read-Host "  Press Enter to close"
  exit 1
}

if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  Write-Host "  [error] pnpm is not installed or not on PATH." -ForegroundColor Red
  Read-Host "  Press Enter to close"
  exit 1
}

# Optional local media pipeline check (warn only so the app still launches).
$HasPython = $null -ne (Get-Command python -ErrorAction SilentlyContinue)
$HasFfmpeg = $null -ne (Get-Command ffmpeg -ErrorAction SilentlyContinue)
$HasPillow = $false
if ($HasPython) {
  & python -c "import PIL" *> $null
  $HasPillow = ($LASTEXITCODE -eq 0)
}
if (-not ($HasPython -and $HasPillow -and $HasFfmpeg)) {
  Write-Host "  [warn] Local media helper check: Python=$HasPython, Pillow=$HasPillow, FFmpeg=$HasFfmpeg" -ForegroundColor DarkYellow
  Write-Host "         UI and OpenRouter chat/director will run; video assembly and metadata stripping require all three." -ForegroundColor DarkYellow
}

# 3. Install dependencies if missing.
if (-not (Test-Path (Join-Path $Root "node_modules"))) {
  Write-Host "  [setup] Installing dependencies..." -ForegroundColor Cyan
  & pnpm install
  if ($LASTEXITCODE -ne 0) {
    Write-Host "  [error] pnpm install failed." -ForegroundColor Red
    Read-Host "  Press Enter to close"
    exit $LASTEXITCODE
  }
}

# 4. Build unified bundle if missing or older than source files.
$BuildMarker = Join-Path $Root ".next\BUILD_ID"
$NeedsBuild = -not (Test-Path $BuildMarker)
if (-not $NeedsBuild) {
  $BundleTime = (Get-Item $BuildMarker).LastWriteTimeUtc
  $WatchPaths = @("src", "public", "next.config.ts", "package.json", "scripts\assemble_master.py", "scripts\strip_metadata.py")
  foreach ($wp in $WatchPaths) {
    $full = Join-Path $Root $wp
    if (-not (Test-Path $full)) { continue }
    $item = Get-Item $full
    if ($item.PSIsContainer) {
      $newer = Get-ChildItem $full -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTimeUtc -gt $BundleTime } | Select-Object -First 1
      if ($newer) { $NeedsBuild = $true; break }
    } elseif ($item.LastWriteTimeUtc -gt $BundleTime) {
      $NeedsBuild = $true; break
    }
  }
}

if ($NeedsBuild) {
  Write-Host "  [build] Building unified frontend + backend bundle..." -ForegroundColor Cyan
  & pnpm bundle
  if ($LASTEXITCODE -ne 0) {
    Write-Host "  [error] Bundle build failed." -ForegroundColor Red
    Read-Host "  Press Enter to close"
    exit $LASTEXITCODE
  }
}

# 5. Start unified standalone server and wait until ready.
Write-Host "  [start] Launching $Url ..." -ForegroundColor Cyan
$env:PORT = $Port
$env:HOSTNAME = "127.0.0.1"

$ServerProc = Start-Process -FilePath "node" -ArgumentList @("scripts/run-server.mjs") -WorkingDirectory $Root -NoNewWindow -PassThru

try {
  $Ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    if ($ServerProc.HasExited) {
      throw "Server exited unexpectedly with code $($ServerProc.ExitCode)."
    }
    if (Test-StudioReady) {
      $Ready = $true
      break
    }
    Start-Sleep -Milliseconds 500
  }

  if (-not $Ready) {
    throw "Server did not become ready at $Url within 30 seconds."
  }

  Write-Host "  [ok] Urlaach Studio is live at $Url" -ForegroundColor Green
  Write-Host "  Press Ctrl+C or close this window to stop the server." -ForegroundColor Gray
  Write-Host ""
  Start-Process $Url

  Wait-Process -Id $ServerProc.Id
} catch {
  Write-Host "  [error] $($_.Exception.Message)" -ForegroundColor Red
  if ($ServerProc -and -not $ServerProc.HasExited) {
    Stop-Process -Id $ServerProc.Id -Force -ErrorAction SilentlyContinue
  }
  Read-Host "  Press Enter to close"
  exit 1
} finally {
  if ($ServerProc -and -not $ServerProc.HasExited) {
    Stop-Process -Id $ServerProc.Id -Force -ErrorAction SilentlyContinue
  }
}

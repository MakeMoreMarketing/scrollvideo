# Checks and installs everything the scrollvideo skill needs (Windows).
# Safe to run more than once: it only installs what is missing.
$ErrorActionPreference = 'Continue'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$fail = $false
function Ok($t)   { Write-Host "  OK  $t" -ForegroundColor Green }
function Miss($t) { Write-Host "  X   $t" -ForegroundColor Red; $script:fail = $true }
function Refresh-Path { $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') }

Write-Host "scrollvideo setup"

$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LocalAppData\Google\Chrome\Application\chrome.exe")
if ($chrome | Where-Object { Test-Path $_ }) { Ok "Google Chrome" } else { Miss "Google Chrome is missing: install it from https://www.google.com/chrome/" }

foreach ($p in @(@('node','OpenJS.NodeJS','Node.js'), @('ffmpeg','Gyan.FFmpeg','ffmpeg'))) {
  if (Get-Command $p[0] -ErrorAction SilentlyContinue) { Ok $p[2]; continue }
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    Write-Host "  ... installing $($p[2]) with winget"
    winget install --id $p[1] -e --silent --accept-package-agreements --accept-source-agreements | Out-Null
    Refresh-Path
  }
  if (Get-Command $p[0] -ErrorAction SilentlyContinue) { Ok "$($p[2]) installed" } else { Miss "$($p[2]) is missing" }
}

if (Get-Command npm -ErrorAction SilentlyContinue) {
  if (Test-Path "$dir\node_modules\playwright") { Ok "Playwright" }
  else {
    Write-Host "  ... installing Playwright"
    $env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = '1'
    Push-Location $dir; npm install --silent --no-fund --no-audit; Pop-Location
    if (Test-Path "$dir\node_modules\playwright") { Ok "Playwright installed" } else { Miss "Playwright install failed" }
  }
} else { Miss "Playwright: needs Node.js first" }

if ($fail) { Write-Host "Not ready yet: fix the items marked X and run this again."; exit 1 }
Write-Host "Ready. Ask Claude Code for a scroll video of any website."

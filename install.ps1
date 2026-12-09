# One-line installer for the scrollvideo skill (Windows PowerShell):
#   irm https://raw.githubusercontent.com/MakeMoreMarketing/scrollvideo/main/install.ps1 | iex
# Installs into %USERPROFILE%\.claude\skills\scrollvideo, or into $env:SCROLLVIDEO_DIR if set.
$target = if ($env:SCROLLVIDEO_DIR) { $env:SCROLLVIDEO_DIR } else { Join-Path $HOME '.claude\skills\scrollvideo' }
$repo = 'https://github.com/MakeMoreMarketing/scrollvideo'

if (Test-Path (Join-Path $target '.git')) {
  Write-Host "Updating $target"; git -C $target pull --ff-only -q
} elseif (Get-Command git -ErrorAction SilentlyContinue) {
  Write-Host "Installing into $target"
  New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
  git clone -q $repo $target
} else {
  Write-Host "Installing into $target (no git found, downloading a zip)"
  $zip = Join-Path $env:TEMP 'scrollvideo.zip'; $tmp = Join-Path $env:TEMP 'scrollvideo-unzip'
  Invoke-WebRequest "$repo/archive/refs/heads/main.zip" -OutFile $zip
  Expand-Archive $zip -DestinationPath $tmp -Force
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  Copy-Item (Join-Path $tmp 'scrollvideo-main\*') $target -Recurse -Force
  Remove-Item $zip, $tmp -Recurse -Force
}

& powershell -ExecutionPolicy Bypass -File (Join-Path $target 'scripts\setup.ps1')

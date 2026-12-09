#!/usr/bin/env bash
# Checks and installs everything the scrollvideo skill needs (macOS / Linux).
# Safe to run more than once: it only installs what is missing.
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
miss() { printf '  \033[31m✗\033[0m %s\n' "$1"; }
FAIL=0

echo "scrollvideo setup"

# Homebrew on Apple Silicon / Intel is not always on PATH in non-login shells
for b in /opt/homebrew/bin/brew /usr/local/bin/brew /home/linuxbrew/.linuxbrew/bin/brew; do
  [ -x "$b" ] && eval "$("$b" shellenv)" && break
done

need_pkg() { # $1 = command, $2 = brew package, $3 = label
  if command -v "$1" >/dev/null 2>&1; then ok "$3"; return; fi
  if command -v brew >/dev/null 2>&1; then
    echo "  … installing $3 with Homebrew"
    brew install "$2" >/dev/null && ok "$3 installed" && return
  fi
  miss "$3 is missing"; FAIL=1
}

# Google Chrome
if [ -d "/Applications/Google Chrome.app" ] || [ -d "$HOME/Applications/Google Chrome.app" ] \
   || command -v google-chrome >/dev/null 2>&1 || command -v google-chrome-stable >/dev/null 2>&1; then
  ok "Google Chrome"
else
  miss "Google Chrome is missing: install it from https://www.google.com/chrome/"; FAIL=1
fi

if ! command -v brew >/dev/null 2>&1 && { ! command -v node >/dev/null 2>&1 || ! command -v ffmpeg >/dev/null 2>&1; }; then
  miss "Homebrew is missing, and it is needed to install Node.js and/or ffmpeg."
  echo '    Paste this in Terminal (it asks for your computer password), then run this setup again:'
  echo '    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
fi
need_pkg node node "Node.js"
need_pkg ffmpeg ffmpeg "ffmpeg"

# Playwright (uses the regular Chrome, so skip its own browser download)
if command -v npm >/dev/null 2>&1; then
  if [ -d "$DIR/node_modules/playwright" ]; then
    ok "Playwright"
  else
    echo "  … installing Playwright"
    (cd "$DIR" && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --silent --no-fund --no-audit) && ok "Playwright installed" || { miss "Playwright install failed"; FAIL=1; }
  fi
else
  miss "Playwright: needs Node.js first"; FAIL=1
fi

if [ $FAIL -eq 0 ]; then echo "Ready. Ask Claude Code for a scroll video of any website."; else echo "Not ready yet: fix the items marked ✗ and run this again."; fi
exit $FAIL

#!/usr/bin/env bash
# One-line installer for the scrollvideo skill (macOS / Linux):
#   curl -fsSL https://raw.githubusercontent.com/MakeMoreMarketing/scrollvideo/main/install.sh | bash
# Installs into ~/.claude/skills/scrollvideo, or into $SCROLLVIDEO_DIR if set.
set -eu
TARGET="${SCROLLVIDEO_DIR:-$HOME/.claude/skills/scrollvideo}"
REPO="https://github.com/MakeMoreMarketing/scrollvideo"

if [ -d "$TARGET/.git" ]; then
  echo "Updating $TARGET"
  git -C "$TARGET" pull --ff-only -q
elif command -v git >/dev/null 2>&1; then
  echo "Installing into $TARGET"
  mkdir -p "$(dirname "$TARGET")"
  git clone -q "$REPO" "$TARGET"
else
  echo "Installing into $TARGET (no git found, downloading a zip)"
  TMP="$(mktemp -d)"
  curl -fsSL "$REPO/archive/refs/heads/main.tar.gz" | tar -xz -C "$TMP"
  mkdir -p "$TARGET" && cp -R "$TMP"/scrollvideo-main/. "$TARGET"/ && rm -rf "$TMP"
fi

bash "$TARGET/scripts/setup.sh"

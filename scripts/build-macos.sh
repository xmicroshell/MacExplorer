#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "=========================================================="
echo "  MacExplorer — Native macOS (.app / .dmg) Builder (Rust)  "
echo "=========================================================="

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "[!] Current OS is $(uname -s). Native .app/.dmg bundling requires macOS (Darwin)."
  echo "    Running standalone Rust engine + Web UI mode instead on http://localhost:3210 ..."
  npm run build
  cargo run --release -p macexplorer-server
  exit 0
fi

if ! command -v cargo >/dev/null 2>&1; then
  echo "[!] Rust/Cargo not found. Install via: curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "[!] Node.js/npm not found. Install via: brew install node"
  exit 1
fi

echo "[1/3] Installing frontend dependencies..."
npm install

echo "[2/3] Building native macOS bundle via Tauri v2 + Rust..."
npx tauri build

APP_PATH="src-tauri/target/release/bundle/macos/MacExplorer.app"
DMG_DIR="src-tauri/target/release/bundle/dmg"

echo ""
echo "[3/3] Build succeeded!"
echo "  • App Bundle: ${APP_PATH}"
echo "  • DMG Image : $(ls -1 "${DMG_DIR}"/*.dmg 2>/dev/null | head -n 1 || echo "${DMG_DIR}")"
echo ""
echo "To install to /Applications and launch immediately:"
echo "  cp -R \"${APP_PATH}\" /Applications/ && open /Applications/MacExplorer.app"

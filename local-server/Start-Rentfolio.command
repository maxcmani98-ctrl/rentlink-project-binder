#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then
  echo "Install Node.js 22.13 or newer from nodejs.org, then start Rentfolio again."
  read -r -p "Press Return to close."
  exit 1
fi
if [[ "$(uname)" = Darwin ]]; then (sleep 2; open http://127.0.0.1:7376) & fi
exec node standalone/server.mjs

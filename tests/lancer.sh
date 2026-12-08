#!/bin/bash
# Usage : tests/lancer.sh [logique|web|themes]   (sans argument : tout)
set -e
cd "$(dirname "$0")/.."
G="${1:-tout}"
CHROME="${CHROME:-/usr/bin/google-chrome}"; export CHROME
if [ "$G" = "tout" ] || [ "$G" = "logique" ]; then node --test tests/*.test.js; python3 tests/test_fusion_regles.py; fi
if [ "$G" = "tout" ] || [ "$G" = "web" ] || [ "$G" = "themes" ]; then
  python3 outils/construire.py dist >/dev/null
  [ -d tests/node_modules ] || (cd tests && npm install --silent)
  (python3 -m http.server 8100 --bind 127.0.0.1 >/dev/null 2>&1 & echo $! > /tmp/socle_http.pid)
  trap 'kill $(cat /tmp/socle_http.pid) 2>/dev/null' EXIT
  sleep 1
  if [ "$G" != "themes" ]; then for f in tests/web/*.js; do [ "$(basename $f)" = "themes_contraste.js" ] || node "$f"; done; fi
  if [ "$G" = "tout" ] || [ "$G" = "themes" ]; then [ -f tests/web/themes_contraste.js ] && node tests/web/themes_contraste.js; fi
fi

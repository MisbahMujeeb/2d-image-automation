#!/bin/sh
# Starts the wizard. Stops an older wizard on the same port first.
# --watch: restart automatically when wizard-server.ts changes.
cd "$(dirname "$0")" || exit 1
PORT="${WIZARD_PORT:-9097}"
BE="/Users/misbah/Desktop/office projects/drop-printers/dp-backend/node_modules"

for pid in $(lsof -nP -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null); do
  if ps -o command= -p "$pid" | grep -q "wizard-server.ts"; then
    echo "Stopping old wizard (pid $pid)"
    parent=$(ps -o ppid= -p "$pid" | tr -d ' ')
    # An old watcher would restart its wizard on the next change, so stop it too.
    ps -o command= -p "$parent" | grep -q -- "--watch-path=wizard-server.ts" && kill "$parent"
    kill "$pid" 2>/dev/null
    while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done
  else
    echo "Port $PORT is used by another program (pid $pid). Set WIZARD_PORT to a free port." >&2
    exit 1
  fi
done

start() {
  NODE_PATH="$BE" exec node --env-file-if-exists=.env "$@" "$BE/.bin/ts-node" --transpile-only --skipProject \
    -O '{"module":"commonjs","esModuleInterop":true}' wizard-server.ts
}

if [ "$1" = "--watch" ]; then
  # Tests rerun on every change next to the server; a failing test does not stop the wizard here.
  node --test --watch flow-rules.test.js rules-loader.test.js &
  TESTS=$!
  trap 'kill "$TESTS" 2>/dev/null' EXIT
  trap 'exit 130' INT TERM
  (start --watch-path=wizard-server.ts)
else
  node --test flow-rules.test.js rules-loader.test.js || { echo "Tests failed, wizard not started." >&2; exit 1; }
  start
fi

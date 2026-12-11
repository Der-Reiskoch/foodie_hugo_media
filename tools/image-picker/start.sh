#!/bin/bash
# Start the image picker and show it in a cmux browser pane.
#
# Picks the first free port at or above PICKER_PORT (9091), so it never collides with the offline
# media server on 9090. Waits until the server answers, opens a cmux pane next to the terminal and
# stays in the foreground, so Ctrl+C stops the server. Outside cmux only the URL is printed.
set -euo pipefail

cd "$(dirname "$0")"

port=""
for p in $(seq "${PICKER_PORT:-9091}" "$(( ${PICKER_PORT:-9091} + 20 ))"); do
  if ! lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1; then port=$p; break; fi
done
[ -n "$port" ] || { echo "Kein freier Port ab ${PICKER_PORT:-9091}." >&2; exit 1; }

PORT="$port" node server.mjs &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT INT TERM

url="http://127.0.0.1:$port/"
ready=""
for _ in $(seq 1 50); do
  if ! kill -0 "$server" 2>/dev/null; then echo "Server ist beim Start abgebrochen." >&2; exit 1; fi
  if curl -fs -o /dev/null "$url" 2>/dev/null; then ready=1; break; fi
  sleep 0.1
done
[ -n "$ready" ] || { echo "Server antwortet auf $url nicht." >&2; exit 1; }

if command -v cmux >/dev/null 2>&1 && cmux browser open-split "$url" >/dev/null 2>&1; then
  echo "Geöffnet in cmux: $url (Beenden mit Ctrl+C)" >&2
else
  echo "Bitte $url im Browser öffnen (Beenden mit Ctrl+C)." >&2
fi

wait "$server"

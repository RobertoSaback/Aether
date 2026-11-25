#!/usr/bin/env bash
# Sets Aether up on this machine: the server starts at login, and Aether opens in a window of its own.
# Safe to run again: a step that is already done is skipped, and the service restarts only when its unit changed.
#
#   scripts/install.sh [--vault <folder>] [--port <number>] [--history] [--no-window] [--no-start]
#
#   --vault     the folder of notes (default ~/Notas)
#   --port      the port on 127.0.0.1 (default 8731)
#   --history   make the vault a Git repository, so every job of the agent becomes a commit (docs/adr/0014)
#   --no-window do not add the launcher that opens Aether in its own window
#   --no-start  write the files and stop: do not touch systemd (for a look at what would be installed)
set -euo pipefail

vault="" port="" history="" window=1 start=1
while [ $# -gt 0 ]; do
  case "$1" in
    --vault) vault="${2:?--vault needs a folder}"; shift 2 ;;
    --port) port="${2:?--port needs a number}"; shift 2 ;;
    --history) history=1; shift ;;
    --no-window) window=""; shift ;;
    --no-start) start=""; shift ;;
    -h|--help) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

repo="$(cd "$(dirname "$0")/.." && pwd)"
say() { printf '%s\n' "$*"; }
need() { say "NEEDS: $*" >&2; exit 2; }

bun="$(command -v bun || true)"
[ -n "$bun" ] || need "Bun, which runs the server. Install it from https://bun.sh and run this again."
command -v claude >/dev/null || say "Note: Claude Code is not on the PATH. Aether opens without it, but the agent will not answer until 'claude' is installed and logged in."
[[ -z "$port" || "$port" =~ ^[0-9]+$ ]] || need "a port that is a number."

folder="${vault:-$HOME/Notas}"
case "$folder" in "~"*) folder="$HOME${folder#\~}" ;; esac
[ -d "$folder" ] || need "the folder of notes at $folder. Create it, or give another with --vault."
folder="$(cd "$folder" && pwd)"

# writes a file only when its content would change; says which of the two happened
changed=""
put() {
  local path="$1" text="$2"
  if [ -f "$path" ] && [ "$(cat "$path")" = "$text" ]; then say "ok       $path"; return; fi
  mkdir -p "$(dirname "$path")"
  printf '%s\n' "$text" > "$path"
  say "written  $path"
  changed="$changed $path"
}

unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
unit="$(sed -e "s|^WorkingDirectory=.*|WorkingDirectory=$repo|" -e "s|^ExecStart=.*|ExecStart=$bun server/server.ts|" "$repo/deploy/aether.service")"
extra=""
[ -z "$vault" ] || extra="${extra}Environment=AETHER_VAULT=$folder"$'\n'
[ -z "$port" ] || extra="${extra}Environment=AETHER_PORT=$port"$'\n'
[ -z "$extra" ] || unit="${unit/$'\n\n[Install]'/$'\n'"${extra%$'\n'}"$'\n\n[Install]'}"
put "$unit_dir/aether.service" "$unit"
unit_changed="$changed"

if [ -n "$window" ]; then
  put "${XDG_DATA_HOME:-$HOME/.local/share}/applications/aether.desktop" "$(sed "s|http://localhost:[0-9]*|http://localhost:${port:-8731}|" "$repo/deploy/aether.desktop")"
fi

if [ -n "$history" ]; then
  command -v git >/dev/null || need "Git, to keep the history of the vault."
  if [ -e "$folder/.git" ]; then say "ok       $folder is already a Git repository"
  else git -C "$folder" init -q && say "created  a Git repository in $folder"; fi
fi

if [ -z "$start" ]; then say "Nothing was started (--no-start)."; exit 0; fi
systemctl --user daemon-reload
if systemctl --user is-active --quiet aether.service; then
  if [ -n "$unit_changed" ]; then systemctl --user restart aether.service; say "restarted aether.service"; else say "ok       aether.service is running"; fi
else
  systemctl --user enable --now aether.service; say "started  aether.service"
fi
say "Aether is at http://localhost:${port:-8731}"

#!/usr/bin/env sh
set -eu

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
CLI_TARGET="$ROOT_DIR/bin/thantra.mjs"
chmod +x "$CLI_TARGET"

CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/thantra"
mkdir -p "$CONFIG_DIR"
cat > "$CONFIG_DIR/config.json" <<EOF
{
  "projectDir": "$ROOT_DIR"
}
EOF

if (cd "$ROOT_DIR" && npm link >/dev/null 2>&1); then
  echo "Installed global 'thantra' command via npm link -> $ROOT_DIR"
  echo "Run from anywhere: thantra start"
  exit 0
fi

LOCAL_BIN="$HOME/.local/bin"
mkdir -p "$LOCAL_BIN"
ln -sf "$CLI_TARGET" "$LOCAL_BIN/thantra"
ln -sf "$CLI_TARGET" "$LOCAL_BIN/nous"
echo "Installed 'thantra' symlink at $LOCAL_BIN/thantra -> $ROOT_DIR"

case ":$PATH:" in
  *":$LOCAL_BIN:"*)
    echo "Run from anywhere: thantra start"
    ;;
  *)
    echo "Add ~/.local/bin to your PATH, then run: thantra start"
    ;;
esac

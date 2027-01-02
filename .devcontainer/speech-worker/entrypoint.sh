#!/bin/bash
set -euo pipefail

(
    launcher=/workspaces/flowt/scripts/speech-evidence/codespace.sh
    for ((attempt = 0; attempt < 60; attempt++)); do
        if [[ -r "$launcher" && -x "${launcher%/*}/.venv/bin/python" && -s "${launcher%/*}/assets/filler.onnx" ]]; then
            if [[ "$(id -u)" == 0 ]]; then
                runuser -u vscode -- bash "$launcher" start
            else
                bash "$launcher" start
            fi
            break
        fi
        sleep 2
    done
) &

exec "$@"

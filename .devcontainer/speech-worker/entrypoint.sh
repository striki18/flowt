#!/bin/bash
set -euo pipefail

launcher=/workspaces/flowt/scripts/speech-evidence/codespace.sh
while true; do
    if [[ -r "$launcher" && -x "${launcher%/*}/.venv/bin/python" && -s "${launcher%/*}/assets/filler.onnx" &&
          -r /workspaces/.flowt-speech/relay-token && -r /workspaces/.flowt-speech/relay-url ]]; then
        if [[ "$(id -u)" == 0 ]]; then
            runuser -u vscode -- bash "$launcher" relay || true
        else
            bash "$launcher" relay || true
        fi
    fi
    sleep 3
done

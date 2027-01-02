#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

if [[ "${1:-}" == install ]]; then
    python -m venv --clear .venv
    .venv/bin/pip install --no-cache-dir -r requirements.txt
    sh install-models.sh
    exit
fi

[[ "${1:-}" == start ]]
[[ -x .venv/bin/python && -s assets/filler.onnx ]] || exit 0
if [[ -r /workspaces/.flowt-speech/relay-url && -r /workspaces/.flowt-speech/relay-token ]]; then
    export FLOWT_RELAY_URL="$(</workspaces/.flowt-speech/relay-url)"
    export FLOWT_RELAY_TOKEN_FILE=/workspaces/.flowt-speech/relay-token
    nohup flock -n /tmp/flowt-speech-relay.lock .venv/bin/python relay.py </dev/null >"${TMPDIR:-/tmp}/flowt-speech-relay.log" 2>&1 &
    exit
fi
if [[ -z "${FLOWT_SPEECH_TOKEN:-}" && -r /workspaces/.flowt-speech/token ]]; then
    export FLOWT_SPEECH_TOKEN="$(</workspaces/.flowt-speech/token)"
fi
[[ -n "${FLOWT_SPEECH_TOKEN:-}" ]] || exit 0
if curl --silent --fail --max-time 2 http://127.0.0.1:8080/healthz >/dev/null; then
    exit
fi
export FLOWT_SPEECH_HOST=0.0.0.0 PORT=8080
nohup .venv/bin/python serve.py </dev/null >"${TMPDIR:-/tmp}/flowt-speech.log" 2>&1 &

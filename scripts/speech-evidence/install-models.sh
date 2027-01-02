#!/bin/sh
set -eu

root="$(cd "$(dirname "$0")" && pwd)/assets"
mkdir -p "$root/asr"
archive="$(mktemp)"
trap 'rm -f "$archive"' EXIT

download() {
    curl -fsSL --retry 3 "$1" -o "$2"
    printf '%s  %s\n' "$3" "$2" | sha256sum -c -
}

download https://github.com/CrispStrobe/CrispASR/releases/download/v0.8.61/crispasr-linux-x86_64.tar.gz \
    "$archive" f1ada06d9b60820d5367df9b1b4f53aca3197000c2228821a9faa93cc8de474b
tar -xzf "$archive" -C "$root/asr"
executable="$(find "$root/asr" -type f -name crispasr -print -quit)"
test -x "$executable"
ln -sfn "${executable#"$root/"}" "$root/crispasr"
"$root/crispasr" --version

download https://huggingface.co/cstr/cohere-transcribe-2.0-nano-GGUF/resolve/e6ea048e799a67d0d41085ccb48d72f34a6aaecb/cohere-transcribe-2-nano-q8_0.gguf \
    "$root/nano.gguf" 190d17c4cc5eb57cea55d4b8dae41ec1c033c6f7e8a7bd1efcd526d0cc4e9037
download https://huggingface.co/FrameHold/filler-3class-v3-onnx/resolve/b4300d44bd9449f94b0a5c484f5c82cb540dc5a4/filler_3class_v3_fp16.onnx \
    "$root/filler.onnx" e162afb5e9e16852e6c981135e8b50024ba64e97b6a479f42fec9668696115aa

# Saved-recording speech worker

The Flowt backend uses this private worker for Practice and Apply recordings, including recorded Remix and Freestyle attempts. It runs Cohere Transcribe 2 Nano in verbatim mode, measures quiet intervals on the waveform, and runs the same FrameHold model used by Android. It needs no model API key. Gemini still provides live coaching and reviews the speaking task.

Install the Python dependencies for the worker and obtain the CrispASR CPU executable with Cohere v2 support. Point the worker at the matching Cohere Transcribe 2 Nano Q8_0 GGUF from cstr/cohere-transcribe-2.0-nano-GGUF and the FrameHold ONNX file used by the Android build. The worker does not download weights.

Set these environment variables and run `python scripts/speech-evidence/serve.py`:

| Variable | Value |
| --- | --- |
| `FLOWT_CRISPASR_PATH` | Path to the CrispASR executable |
| `FLOWT_COHERE_MODEL_PATH` | Path to the matching Nano GGUF |
| `FLOWT_FRAMEHOLD_MODEL_PATH` | Path to FrameHold's `filler.onnx` |
| `FLOWT_SPEECH_TOKEN` | Private shared token, at least 24 characters |
| `FLOWT_SPEECH_PORT` | Optional loopback port, defaults to 8821 |

Set `FLOWT_SPEECH_URL=http://127.0.0.1:8821/analyse` and the same `FLOWT_SPEECH_TOKEN` in the local backend's server environment. Neither setting belongs in browser build variables. The worker defaults to loopback and writes only temporary working files.

## Hosted worker

Build the Linux x86-64 image with `docker build --platform linux/amd64 -t flowt-speech scripts/speech-evidence` from the repository root. The image includes the pinned model files. Set `FLOWT_SPEECH_TOKEN` as a runtime secret. The container accepts traffic on port 8080 by default and honors the host's `PORT` setting.

On managed Linux Python hosting that builds from source, run `pip install -r requirements.txt && sh install-models.sh` from this directory at build time. Start with `FLOWT_SPEECH_HOST=0.0.0.0 python serve.py`, set the serving port to match `PORT` or `FLOWT_SPEECH_PORT`, and keep the token in the host's secret configuration.

Use the host's HTTPS endpoint with a path of `/analyse` for the deployed backend. Verify `/healthz` returns 200, an unauthenticated `POST /analyse` returns 401, and an authenticated synthetic recording is accepted by the deployed backend before turning on the production integration.

## Private Codespaces testing

Use the `.devcontainer/speech-worker/devcontainer.json` configuration with a two-core machine and a short idle timeout. Set a Codespaces spending limit that blocks paid usage before creating the machine. Set `FLOWT_SPEECH_TOKEN` as a Codespaces secret restricted to this repository. The first setup installs the models on the remote machine. The worker starts again with the Codespace, and no local Docker daemon is required.

For a development smoke test, port 8080 can be forwarded through the Codespaces HTTPS proxy. The `/analyse` route requires the worker token on every request. GitHub resets a public forwarded port to private on restart. The Flowt backend needs a stable authenticated route before this setup can be enabled for unattended use. Test both authorised and unauthorised requests before sending any personal recording.

When a stable route is available, set `FLOWT_WORKER_HEALTH_URL` to its HTTPS `/healthz` address in the control function. Configure the assessment service with the matching HTTPS `/analyse` address.

For the settings controls, set `FLOWT_CODESPACE_NAME` to the one private Codespace managed by the backend. Configure `FLOWT_CODESPACE_TOKEN` with a separate fine-grained GitHub token limited to the Flowt repository and the permissions needed to read and start or stop a Codespace. Set `FLOWT_WORKER_CONTROL_KEY` to a separate randomly generated key on the backend. Build the private client with `VITE_FLOWT_WORKER_CONTROL_URL` pointing to the `flowt-worker-control` Edge Function. The panel is opened at `/studio/settings?worker=1`. It stores the entered control key for the browser session. The GitHub token stays on the backend.

If verification fails, dialogue with readable learner captions can still receive content feedback. Unverified filler and pause claims cannot affect grades or build retention targets. Recorded-only sessions can retry when the worker is available. Existing saved attempts retain their original evidence.

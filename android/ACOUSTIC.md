# Android acoustic checks

The Android build packages the unmodified Apache-2.0 [FrameHold V3 FP16 model](https://huggingface.co/FrameHold/filler-3class-v3-onnx) with ONNX Runtime Android 1.22.0. Android API 24 or later is required. Run Gradle task `:app:prepareFillerModel` online before an offline build. The artifact is pinned to a revision and SHA-256 in drop-model.gradle. The detector runs locally. The existing assessment service and retrieval of stored audio still require network access.

The Capacitor plugin accepts bounded mono PCM16 packets at 16 kHz. Each prediction covers 20 ms. The decoder keeps four seconds per window with one second of context on either side where available. It groups combined uh/um probabilities at or above 0.35 across gaps of up to three frames, requiring spans of four frames or more. These are starting settings from the model card, not validated precision estimates for Flowt.

For dialogue, require full containment within a learner turn and reject overlap with the coach. Incorrect caption boundaries can hide events. Count only candidate events for review. An event alone cannot add points, subtract points, or create a retention target. Events inconsistent with existing um/uh observations prevent verification. Other lexical fillers require context. An empty result is not proof of fluent speech. Stored checks contain timing and labels, not an additional audio copy.

## Validation

Run `node --test android/*.test.mjs`. For an actual accuracy test, independently annotate learner-only um and uh times before displaying predictions. Compare events one-to-one within a predeclared tolerance, separating missed events from false alarms. Report precision and recall separately for each speaker, noise condition and microphone. Keep recordings and annotations outside the repository.

export function measure(
  samples: Float32Array,
  turns: { speaker: string; text: string; startMs?: number; endMs?: number }[],
  duration: number,
  lost?: number,
): { signalOkay: boolean; active: number; elapsed: number; pauseMs: number[] }

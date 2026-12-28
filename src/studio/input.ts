const key = "flowt.input.v1";
export function selectedInput() {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}
export function selectInput(id: string) {
  if (id) localStorage.setItem(key, id);
  else localStorage.removeItem(key);
}
export function practiceMic() {
  const id = selectedInput();
  return navigator.mediaDevices
    .getUserMedia({
      audio: {
        ...(id ? { deviceId: { exact: id } } : {}),
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    .catch((error) => {
      if (id && ["NotFoundError", "OverconstrainedError"].includes(error.name))
        throw new Error(
          "Selected microphone unavailable. Choose another in Settings → Device check.",
        );
      throw error;
    });
}

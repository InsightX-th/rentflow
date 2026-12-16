import jsQR from "jsqr";

interface Detector { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type DetectorClass = new (options: { formats: string[] }) => Detector;

/**
 * Reads codes from the camera until stopped. Chrome on Android and macOS read
 * QR and barcodes natively; elsewhere (Safari, Firefox) jsQR reads QR only,
 * which is enough because every label carries both.
 */
export const useCodeCamera = (onCode: (code: string) => void) => {
  const video = ref<HTMLVideoElement>();
  const active = ref(false);
  const supported = ref(false);
  const error = ref("");
  let stream: MediaStream | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    active.value = false;
    clearTimeout(timer);
    stream?.getTracks().forEach((track) => track.stop());
    stream = undefined;
  };

  const nativeReader = () => {
    const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
    if (!Native) return undefined;
    const detector = new Native({ formats: ["qr_code", "code_128", "ean_13", "ean_8", "code_39", "upc_a", "upc_e"] });
    return async (source: HTMLVideoElement) => (await detector.detect(source))[0]?.rawValue;
  };

  const fallbackReader = () => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    return async (source: HTMLVideoElement) => {
      if (!context || !source.videoWidth) return undefined;
      const scale = Math.min(1, 640 / source.videoWidth);
      canvas.width = source.videoWidth * scale;
      canvas.height = source.videoHeight * scale;
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(data, width, height)?.data;
    };
  };

  const start = async () => {
    if (active.value) return;
    active.value = true;
    error.value = "";
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (!active.value) return media.getTracks().forEach((track) => track.stop());
      stream = media;
      await nextTick();
      if (!video.value) return stop();
      video.value.srcObject = media;
      await video.value.play();
    } catch {
      stop();
      error.value = "เปิดกล้องไม่สำเร็จ กรุณาตรวจสิทธิ์กล้องหรือกรอกรหัส";
      return;
    }
    let read = nativeReader() ?? fallbackReader();
    let last = "";
    let seenAt = 0;
    const loop = async () => {
      if (!active.value || !video.value) return;
      try {
        const code = (await read(video.value))?.trim();
        // The same label stays in view for many frames; report it once until it is gone for a moment.
        if (code && (code !== last || Date.now() - seenAt > 1500) && active.value) onCode(code);
        if (code) { last = code; seenAt = Date.now(); }
      } catch {
        // Some browsers expose a detector that fails at run time.
        read = fallbackReader();
      }
      if (active.value) timer = setTimeout(loop, 180);
    };
    await loop();
  };

  onMounted(() => { supported.value = Boolean(navigator.mediaDevices?.getUserMedia); });
  onBeforeUnmount(stop);
  return { video, active, supported, error, start, stop };
};

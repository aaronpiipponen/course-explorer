/**
 * The one place that opens the camera and reads codes from its frames.
 *
 * Every ready video frame is drawn into an off-screen canvas whose longer side is at most
 * `SCAN_MAX_SIDE` pixels, and the pixels are handed to the one reader. The hook makes no network
 * request, and every track it opens is stopped when the camera fails, the hook turns inactive or
 * it unmounts.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import jsQR from "jsqr";
import { SCAN_MAX_SIDE } from "../profiles/codeTransfer";

const UNAVAILABLE = "The camera is not available here";
const REFUSED = "Camera access was not allowed";

/** Map one camera failure onto the message the scanner page shows. */
function cameraError(caught: unknown): Error {
  const name = caught instanceof Error ? caught.name : "";
  if (name === "NotFoundError" || name === "NotReadableError")
    return new Error(UNAVAILABLE);
  if (name === "NotAllowedError" || name === "SecurityError")
    return new Error(REFUSED);
  return caught instanceof Error ? caught : new Error(String(caught));
}

/**
 * Read codes from the camera while `active`, passing every decoded text to `onText`.
 *
 * `error` names the failure that stopped the camera, and it is null while the camera runs.
 */
export function useCameraScanner({
  active,
  onText,
}: {
  active: boolean;
  onText(text: string): void;
}): {
  videoRef: RefObject<HTMLVideoElement | null>;
  error: Error | null;
} {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<Error | null>(null);
  // A new callback identity must not restart the camera, so the loop reads the latest one here.
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);
  useEffect(() => {
    if (!active) return;
    setError(null);
    if (navigator.mediaDevices?.getUserMedia === undefined) {
      setError(new Error(UNAVAILABLE));
      return;
    }
    let stopped = false;
    let frame = 0;
    let stream: MediaStream | null = null;
    const stopTracks = () => {
      if (stream !== null) {
        for (const track of stream.getTracks()) track.stop();
        stream = null;
      }
      const video = videoRef.current;
      if (video !== null) video.srcObject = null;
    };
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("The camera canvas has no context");
    const read = () => {
      frame = requestAnimationFrame(read);
      const video = videoRef.current;
      if (
        video === null ||
        video.videoWidth === 0 ||
        video.readyState < video.HAVE_CURRENT_DATA
      )
        return;
      const scale = Math.min(
        1,
        SCAN_MAX_SIDE / Math.max(video.videoWidth, video.videoHeight),
      );
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.drawImage(video, 0, 0, width, height);
      const found = jsQR(
        context.getImageData(0, 0, width, height).data,
        width,
        height,
        { inversionAttempts: "dontInvert" },
      );
      if (found !== null) onTextRef.current(found.data);
    };
    void navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      })
      .then(
        (opened) => {
          if (stopped) {
            for (const track of opened.getTracks()) track.stop();
            return;
          }
          stream = opened;
          const video = videoRef.current;
          if (video === null) {
            for (const track of opened.getTracks()) track.stop();
            stream = null;
            return;
          }
          video.srcObject = opened;
          return video.play().then(() => {
            if (!stopped) read();
          });
        },
        (caught) => {
          if (!stopped) setError(cameraError(caught));
        },
      )
      .catch((caught: unknown) => {
        if (stopped) return;
        stopTracks();
        setError(cameraError(caught));
      });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stopTracks();
    };
  }, [active]);
  return { videoRef, error };
}

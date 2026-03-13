import { useEffect, useRef, useState } from "react";

import { captureVideoFrame } from "../utils/images";

const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" }
  }
};

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const isSupported =
    typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
  const isSecureContextReady = typeof window === "undefined" ? true : window.isSecureContext;

  useEffect(() => {
    return () => {
      stopStream(stream);
    };
  }, [stream]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) {
      return;
    }

    video.srcObject = stream;

    const playPreview = async () => {
      try {
        await video.play();
      } catch {
        // Ignore autoplay failures; the user can still tap the preview controls.
      }
    };

    void playPreview();

    return () => {
      if (video.srcObject === stream) {
        video.srcObject = null;
      }
    };
  }, [stream]);

  function clearError() {
    setError(null);
  }

  async function startCamera() {
    if (!isSupported) {
      setError("Camera access is not supported in this browser.");
      return;
    }

    if (!isSecureContextReady) {
      setError("Camera access requires HTTPS or localhost.");
      return;
    }

    setIsStarting(true);
    setError(null);

    try {
      stopStream(stream);
      const nextStream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
      setStream(nextStream);
    } catch (startError) {
      const message =
        startError instanceof Error ? startError.message : "Unable to start the camera.";
      setError(message);
      setStream(null);
    } finally {
      setIsStarting(false);
    }
  }

  function stopCamera() {
    stopStream(stream);
    setStream(null);
  }

  async function capturePhoto() {
    const video = videoRef.current;

    if (!video || !stream) {
      throw new Error("Camera is not active.");
    }

    setError(null);
    return captureVideoFrame(video);
  }

  return {
    videoRef,
    error,
    clearError,
    isLive: stream !== null,
    isSecureContextReady,
    isStarting,
    isSupported,
    capturePhoto,
    startCamera,
    stopCamera
  };
}


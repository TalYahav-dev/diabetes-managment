import { type ChangeEvent, useId, useState } from "react";

import { useCamera } from "../hooks/useCamera";
import { useObjectUrl } from "../hooks/useObjectUrl";
import { createThumbnailBlob } from "../utils/images";

interface PhotoCaptureProps {
  photoBlob: Blob | null;
  photoThumbnail: Blob | null;
  onChange: (payload: { photoBlob: Blob | null; photoThumbnail: Blob | null }) => void;
}

export default function PhotoCapture({ photoBlob, photoThumbnail, onChange }: PhotoCaptureProps) {
  const fileInputId = useId();
  const previewUrl = useObjectUrl(photoBlob ?? photoThumbnail);
  const { capturePhoto, clearError, error, isLive, isSecureContextReady, isStarting, isSupported, startCamera, stopCamera, videoRef } =
    useCamera();

  const [isProcessing, setIsProcessing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function applyPhoto(nextPhotoBlob: Blob) {
    setIsProcessing(true);
    setLocalError(null);
    clearError();

    try {
      const nextPhotoThumbnail = await createThumbnailBlob(nextPhotoBlob);
      onChange({
        photoBlob: nextPhotoBlob,
        photoThumbnail: nextPhotoThumbnail
      });
      stopCamera();
    } catch (applyError) {
      setLocalError(applyError instanceof Error ? applyError.message : "Unable to prepare the image.");
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleCaptureClick() {
    try {
      const capturedPhoto = await capturePhoto();
      await applyPhoto(capturedPhoto);
    } catch (captureError) {
      setLocalError(captureError instanceof Error ? captureError.message : "Unable to capture the photo.");
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0];
    event.target.value = "";

    if (!nextFile) {
      return;
    }

    await applyPhoto(nextFile);
  }

  function handleRemovePhoto() {
    stopCamera();
    setLocalError(null);
    clearError();
    onChange({
      photoBlob: null,
      photoThumbnail: null
    });
  }

  const message =
    localError ??
    error ??
    (!isSupported
      ? "Camera access is not supported here. Uploading a photo still works."
      : !isSecureContextReady
        ? "Camera access needs HTTPS or localhost. Uploading a photo still works."
        : "Uses the rear camera when available and stores a thumbnail for fast lists.");

  return (
    <section className="rounded-[2rem] bg-[#f5f0fa] p-6 clay">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-[#3d3252]">Meal photo</h3>
          <p className="mt-1 text-sm leading-6 text-[#7b6f96]">
            Capture from the camera or choose an image file. Photos stay local in IndexedDB.
          </p>
        </div>
        {photoBlob ? (
          <span className="rounded-full bg-[#d1fae5] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#065f46] clay-tag">
            Photo saved
          </span>
        ) : null}
      </div>

      <div className="mt-5 overflow-hidden rounded-[1.5rem] bg-[#ede8f5] clay-inset">
        {isLive ? (
          <video
            ref={videoRef}
            autoPlay
            className="aspect-[4/3] w-full bg-[#3d3252] object-cover"
            muted
            playsInline
          />
        ) : previewUrl ? (
          <img
            alt="Meal preview"
            className="aspect-[4/3] w-full object-cover"
            src={previewUrl}
          />
        ) : (
          <div className="flex aspect-[4/3] items-center justify-center px-6 text-center text-sm leading-6 text-[#8b7fa8]">
            No photo attached yet. Use the camera for a quick shot or upload an existing image.
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        {isLive ? (
          <>
            <button
              className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-5 py-3 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed] disabled:cursor-not-allowed"
              disabled={isProcessing}
              onClick={() => void handleCaptureClick()}
              type="button"
            >
              {isProcessing ? "Processing..." : "Capture photo"}
            </button>
            <button
              className="inline-flex items-center justify-center rounded-full bg-[#ede8f5] px-5 py-3 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
              onClick={stopCamera}
              type="button"
            >
              Stop camera
            </button>
          </>
        ) : (
          <button
            className="inline-flex items-center justify-center rounded-full bg-[#8b5cf6] px-5 py-3 text-sm font-bold text-white clay-btn hover:bg-[#7c3aed] disabled:cursor-not-allowed"
            disabled={!isSupported || !isSecureContextReady || isStarting || isProcessing}
            onClick={() => void startCamera()}
            type="button"
          >
            {isStarting ? "Starting camera..." : photoBlob ? "Retake with camera" : "Start camera"}
          </button>
        )}

        <label
          className="inline-flex cursor-pointer items-center justify-center rounded-full bg-[#ede8f5] px-5 py-3 text-sm font-bold text-[#6b5f83] clay-btn hover:bg-[#f5f0fa]"
          htmlFor={fileInputId}
        >
          Upload photo
        </label>
        <input
          accept="image/*"
          capture="environment"
          className="sr-only"
          id={fileInputId}
          onChange={(event) => void handleFileChange(event)}
          type="file"
        />

        {photoBlob || isLive ? (
          <button
            className="inline-flex items-center justify-center rounded-full bg-[#ffe4e6] px-5 py-3 text-sm font-bold text-[#be123c] clay-btn hover:bg-[#fecdd3]"
            onClick={handleRemovePhoto}
            type="button"
          >
            Remove photo
          </button>
        ) : null}
      </div>

      <p
        className={`mt-4 text-sm leading-6 ${
          localError || error ? "font-medium text-[#be123c]" : "text-[#8b7fa8]"
        }`}
      >
        {message}
      </p>
    </section>
  );
}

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
    <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Meal photo</h3>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Capture from the camera or choose an image file. Photos stay local in IndexedDB.
          </p>
        </div>
        {photoBlob ? (
          <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium uppercase tracking-[0.12em] text-teal-800">
            Photo saved
          </span>
        ) : null}
      </div>

      <div className="mt-5 overflow-hidden rounded-[1.5rem] border border-slate-200 bg-slate-100">
        {isLive ? (
          <video
            ref={videoRef}
            autoPlay
            className="aspect-[4/3] w-full bg-slate-950 object-cover"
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
          <div className="flex aspect-[4/3] items-center justify-center px-6 text-center text-sm leading-6 text-slate-500">
            No photo attached yet. Use the camera for a quick shot or upload an existing image.
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        {isLive ? (
          <>
            <button
              className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={isProcessing}
              onClick={() => void handleCaptureClick()}
              type="button"
            >
              {isProcessing ? "Processing..." : "Capture photo"}
            </button>
            <button
              className="inline-flex items-center justify-center rounded-full border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-white"
              onClick={stopCamera}
              type="button"
            >
              Stop camera
            </button>
          </>
        ) : (
          <button
            className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
            disabled={!isSupported || !isSecureContextReady || isStarting || isProcessing}
            onClick={() => void startCamera()}
            type="button"
          >
            {isStarting ? "Starting camera..." : photoBlob ? "Retake with camera" : "Start camera"}
          </button>
        )}

        <label
          className="inline-flex cursor-pointer items-center justify-center rounded-full border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-white"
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
            className="inline-flex items-center justify-center rounded-full border border-rose-200 px-5 py-3 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
            onClick={handleRemovePhoto}
            type="button"
          >
            Remove photo
          </button>
        ) : null}
      </div>

      <p
        className={`mt-4 text-sm leading-6 ${
          localError || error ? "text-rose-700" : "text-slate-500"
        }`}
      >
        {message}
      </p>
    </section>
  );
}


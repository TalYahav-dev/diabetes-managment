function createCanvas(width: number, height: number) {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement | OffscreenCanvas, quality: number) {
  if (typeof OffscreenCanvas !== "undefined" && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: "image/jpeg", quality });
  }

  const htmlCanvas = canvas as HTMLCanvasElement;

  return new Promise<Blob>((resolve, reject) => {
    htmlCanvas.toBlob(
      (blob: Blob | null) => {
        if (!blob) {
          reject(new Error("Unable to create an image blob."));
          return;
        }

        resolve(blob);
      },
      "image/jpeg",
      quality
    );
  });
}

async function loadImageElement(blob: Blob) {
  const objectUrl = URL.createObjectURL(blob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const nextImage = new Image();
      nextImage.onload = () => resolve(nextImage);
      nextImage.onerror = () => reject(new Error("Unable to load image preview."));
      nextImage.src = objectUrl;
    });

    return image;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function createThumbnailBlob(source: Blob, width = 200) {
  const image = await loadImageElement(source);
  const targetWidth = Math.max(1, Math.min(width, image.naturalWidth || width));
  const aspectRatio = (image.naturalHeight || targetWidth) / (image.naturalWidth || targetWidth);
  const targetHeight = Math.max(1, Math.round(targetWidth * aspectRatio));
  const canvas = createCanvas(targetWidth, targetHeight);
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Unable to create an image context.");
  }

  context.drawImage(image, 0, 0, targetWidth, targetHeight);
  return canvasToBlob(canvas, 0.82);
}

export async function captureVideoFrame(video: HTMLVideoElement) {
  if (video.videoWidth === 0 || video.videoHeight === 0) {
    throw new Error("Camera preview is not ready yet.");
  }

  const canvas = createCanvas(video.videoWidth, video.videoHeight);
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Unable to capture a frame from the camera.");
  }

  context.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
  return canvasToBlob(canvas, 0.9);
}

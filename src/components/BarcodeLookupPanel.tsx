import { type ChangeEvent, useEffect, useId, useRef, useState } from "react";

import { addFoodToMeal, calculateCarbsForPortion } from "../hooks/useMealFoods";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { lookupFoodByBarcode } from "../services/foodSearch";
import type { FoodSearchResult } from "../types";

const CAMERA_SCAN_CONFIG = {
  aspectRatio: 1.777778,
  disableFlip: true,
  fps: 10,
  qrbox: {
    height: 140,
    width: 320
  }
};

let barcodeScannerModulePromise: Promise<typeof import("html5-qrcode")> | null = null;

interface BarcodeLookupPanelProps {
  mealId: string;
  onFoodAdded?: () => void;
  onOpenManualSearch?: () => void;
}

interface StatusMessage {
  message: string;
  tone: "error" | "success";
}

function sanitiseBarcode(value: string) {
  return value.replace(/\D/g, "");
}

function statusClasses(tone: StatusMessage["tone"]) {
  return tone === "success"
    ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
    : "border border-rose-200 bg-rose-50 text-rose-700";
}

async function loadBarcodeScannerModule() {
  if (!barcodeScannerModulePromise) {
    barcodeScannerModulePromise = import("html5-qrcode");
  }

  return barcodeScannerModulePromise;
}

export default function BarcodeLookupPanel({
  mealId,
  onFoodAdded,
  onOpenManualSearch
}: BarcodeLookupPanelProps) {
  const isOnline = useOnlineStatus();
  const fileInputId = useId();
  const scannerElementId = useId().replace(/:/g, "");
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const hasHandledScanRef = useRef(false);

  const [barcode, setBarcode] = useState("");
  const [matchedFood, setMatchedFood] = useState<FoodSearchResult | null>(null);
  const [portionG, setPortionG] = useState("100");
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isPreparingScanner, setIsPreparingScanner] = useState(false);
  const [isScanningImage, setIsScanningImage] = useState(false);
  const [status, setStatus] = useState<StatusMessage | null>(null);

  const isCameraSupported =
    typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
  const isSecureContextReady = typeof window === "undefined" ? true : window.isSecureContext;
  const parsedPortionG = Number(portionG);
  const calculatedCarbs =
    matchedFood && Number.isFinite(parsedPortionG) && parsedPortionG > 0
      ? calculateCarbsForPortion(matchedFood.carbsPer100g, parsedPortionG)
      : null;

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  useEffect(() => {
    if (!matchedFood) {
      return;
    }

    setPortionG(matchedFood.servingSizeG !== null ? String(matchedFood.servingSizeG) : "100");
  }, [matchedFood]);

  async function ensureScanner() {
    if (scannerRef.current) {
      return scannerRef.current;
    }

    const { Html5Qrcode, Html5QrcodeSupportedFormats } = await loadBarcodeScannerModule();

    scannerRef.current = new Html5Qrcode(scannerElementId, {
      formatsToSupport: [
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E
      ],
      verbose: false
    });

    return scannerRef.current;
  }

  async function stopScanner() {
    const scanner = scannerRef.current;

    if (!scanner) {
      setIsScanning(false);
      return;
    }

    try {
      await scanner.stop();
    } catch {
      // Ignore stop errors when the scanner was not actively running.
    }

    try {
      scanner.clear();
    } catch {
      // Ignore clear errors during teardown.
    }

    scannerRef.current = null;
    setIsScanning(false);
    setIsPreparingScanner(false);
  }

  async function handleBarcodeLookup(nextBarcode: string) {
    const cleanBarcode = sanitiseBarcode(nextBarcode);

    if (!isOnline) {
      setStatus({
        message: "You are offline. Reconnect before looking up packaged foods by barcode.",
        tone: "error"
      });
      return;
    }

    setBarcode(cleanBarcode);
    setIsLookingUp(true);
    setStatus(null);

    try {
      const nextFood = await lookupFoodByBarcode(cleanBarcode);
      setMatchedFood(nextFood);
      setStatus({
        message: `Matched ${nextFood.name} from Open Food Facts barcode data.`,
        tone: "success"
      });
    } catch (error) {
      setMatchedFood(null);
      setStatus({
        message: error instanceof Error ? error.message : "Barcode lookup failed.",
        tone: "error"
      });
    } finally {
      setIsLookingUp(false);
    }
  }

  async function handleStartScanner() {
    if (!isCameraSupported) {
      setStatus({
        message: "Live barcode scan is not supported in this browser. Use a photo or enter the barcode manually.",
        tone: "error"
      });
      return;
    }

    if (!isSecureContextReady) {
      setStatus({
        message: "Live barcode scan needs HTTPS or localhost. You can still scan from a photo or type the barcode.",
        tone: "error"
      });
      return;
    }

    if (!isOnline) {
      setStatus({
        message: "You are offline. Reconnect before scanning and looking up a barcode.",
        tone: "error"
      });
      return;
    }

    setIsPreparingScanner(true);
    setStatus(null);
    hasHandledScanRef.current = false;

    try {
      const scanner = await ensureScanner();

      await scanner.start(
        { facingMode: "environment" },
        CAMERA_SCAN_CONFIG,
        (decodedText) => {
          if (hasHandledScanRef.current) {
            return;
          }

          hasHandledScanRef.current = true;

          void (async () => {
            await stopScanner();
            await handleBarcodeLookup(decodedText);
          })();
        },
        () => {
          // Ignore expected scan misses while the viewfinder is running.
        }
      );

      setIsScanning(true);
    } catch (error) {
      await stopScanner();
      setStatus({
        message: error instanceof Error ? error.message : "Unable to start live barcode scanning.",
        tone: "error"
      });
    } finally {
      setIsPreparingScanner(false);
    }
  }

  async function handleImageFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];
    event.target.value = "";

    if (!selectedFile) {
      return;
    }

    setIsScanningImage(true);
    setStatus(null);

    try {
      await stopScanner();
      const scanner = await ensureScanner();
      const result = await scanner.scanFileV2(selectedFile, false);
      scanner.clear();
      scannerRef.current = null;
      await handleBarcodeLookup(result.decodedText);
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Unable to scan a barcode from that image.",
        tone: "error"
      });
    } finally {
      setIsScanningImage(false);
    }
  }

  async function handleAddPortion(nextPortionG: number, label: string) {
    if (!matchedFood) {
      return;
    }

    setIsAdding(true);
    setStatus(null);

    try {
      await addFoodToMeal(mealId, matchedFood, nextPortionG);
      setStatus({
        message: `${matchedFood.name} added to the meal using ${label}.`,
        tone: "success"
      });
      onFoodAdded?.();
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Unable to add the scanned product to the meal.",
        tone: "error"
      });
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <section className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Barcode lookup</h3>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Prefer this for packaged foods like snack bars, yogurt cups, or bottled drinks. Barcode lookup is more
            reliable than photo estimation for branded items.
          </p>
        </div>
        <button
          className="inline-flex items-center justify-center rounded-full border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isPreparingScanner || isScanning || isScanningImage}
          onClick={() => void (isScanning ? stopScanner() : handleStartScanner())}
          type="button"
        >
          {isPreparingScanner ? "Starting scanner..." : isScanning ? "Stop scanner" : "Start live scan"}
        </button>
      </div>

      {!isOnline ? (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          You are offline. Barcode lookup needs a connection to fetch product nutrition data.
        </div>
      ) : null}

      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-slate-700">Barcode digits</span>
          <input
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white"
            inputMode="numeric"
            onChange={(event) => setBarcode(sanitiseBarcode(event.target.value))}
            placeholder="7290103770001"
            type="text"
            value={barcode}
          />
        </label>
        <button
          className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400 sm:self-end"
          disabled={isLookingUp || isScanningImage}
          onClick={() => void handleBarcodeLookup(barcode)}
          type="button"
        >
          {isLookingUp ? "Looking up..." : "Lookup barcode"}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <label
          className="inline-flex cursor-pointer items-center justify-center rounded-full border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-white"
          htmlFor={fileInputId}
        >
          {isScanningImage ? "Scanning image..." : "Scan from photo"}
        </label>
        <input
          accept="image/*"
          capture="environment"
          className="sr-only"
          id={fileInputId}
          onChange={(event) => void handleImageFileChange(event)}
          type="file"
        />
        <button
          className="inline-flex items-center justify-center rounded-full border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-white"
          onClick={onOpenManualSearch}
          type="button"
        >
          Search manually instead
        </button>
      </div>

      <p className="mt-4 text-sm leading-6 text-slate-500">
        Live scanning needs HTTPS or localhost. The photo option still works on phones because it uses the file picker.
      </p>

      <div className={isScanning ? "mt-5 overflow-hidden rounded-[1.5rem] border border-slate-200 bg-slate-950" : "hidden"}>
        <div
          className={isScanning ? "min-h-64 w-full" : "h-0 w-0 overflow-hidden"}
          id={scannerElementId}
        />
      </div>

      {status ? (
        <div className={`mt-4 rounded-2xl px-4 py-3 text-sm leading-6 ${statusClasses(status.tone)}`}>
          {status.message}
        </div>
      ) : null}

      {matchedFood ? (
        <div className="mt-5 rounded-[1.5rem] border border-white/70 bg-slate-50/80 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Matched product</p>
              <h4 className="mt-2 text-xl font-semibold text-slate-900">{matchedFood.name}</h4>
              {matchedFood.brand ? <p className="mt-1 text-sm text-slate-500">{matchedFood.brand}</p> : null}
              <p className="mt-2 text-sm text-slate-500">Barcode {matchedFood.sourceId}</p>
            </div>
            <div className="rounded-[1.5rem] bg-teal-50 px-4 py-3 text-right">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-teal-700">Carbs</p>
              <p className="mt-1 text-2xl font-semibold text-teal-950">{matchedFood.carbsPer100g.toFixed(1)} g</p>
              <p className="text-xs text-teal-700">per 100 g</p>
            </div>
          </div>

          {matchedFood.servingSizeG !== null && matchedFood.carbsPerServing !== null ? (
            <div className="mt-4 rounded-2xl border border-teal-100 bg-white px-4 py-3 text-sm leading-6 text-slate-600">
              Label serving: {matchedFood.servingSizeG.toFixed(0)} g for {matchedFood.carbsPerServing.toFixed(1)} g
              carbs.
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
              This product did not include a reliable label serving size. Add a custom gram portion instead.
            </div>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Custom portion (g)</span>
              <input
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-teal-500"
                inputMode="decimal"
                min="1"
                onChange={(event) => setPortionG(event.target.value)}
                step="0.1"
                type="number"
                value={portionG}
              />
            </label>
            <button
              className="inline-flex items-center justify-center rounded-full border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isAdding || !Number.isFinite(parsedPortionG) || parsedPortionG <= 0}
              onClick={() => void handleAddPortion(parsedPortionG, `${parsedPortionG.toFixed(1)} g`)}
              type="button"
            >
              {isAdding ? "Adding..." : "Add custom grams"}
            </button>
          </div>

          <div className="mt-4 rounded-[1.5rem] bg-teal-50 px-4 py-4">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-teal-700">Calculated carbs</p>
            <p className="mt-1 text-3xl font-semibold text-teal-950">
              {calculatedCarbs !== null ? `${calculatedCarbs.toFixed(1)} g` : "--"}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            {matchedFood.servingSizeG !== null ? (
              <button
                className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                disabled={isAdding}
                onClick={() => void handleAddPortion(matchedFood.servingSizeG ?? 0, "the label serving")}
                type="button"
              >
                Add label serving
              </button>
            ) : null}
            <button
              className="inline-flex items-center justify-center rounded-full border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-white"
              onClick={onOpenManualSearch}
              type="button"
            >
              Search manually instead
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

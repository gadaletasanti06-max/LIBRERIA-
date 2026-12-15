import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, QrCode, Upload, X } from 'lucide-react';
import { resolveQrScanTarget, type QrScanTarget } from '../utils/bookstoreLogic';

interface QrScannerModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  placeholder?: string;
  onClose: () => void;
  onDetected?: (target: QrScanTarget, rawText: string) => string | void;
  renderResult?: (
    target: QrScanTarget,
    rawText: string,
    clearResult: () => void
  ) => ReactNode;
}

export function QrScannerModal({
  open,
  title = 'Escanear código QR',
  subtitle = 'Usá la cámara, subí una foto del QR o ingresá el código SKU / #orden.',
  placeholder = 'Ej. 7791234001014, #14 o URL con ?articulo= / ?orden=',
  onClose,
  onDetected,
  renderResult,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [detected, setDetected] = useState<{ target: QrScanTarget; rawText: string } | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setDetected(null);
      setManualInput('');
      setParseError(null);
      setCameraError(null);
    }
    return () => {
      stopCamera();
    };
  }, [open, stopCamera]);

  const handleDecodedText = useCallback(
    (rawText: string) => {
      setParseError(null);
      const target = resolveQrScanTarget(rawText);
      if (!target) {
        setParseError('No se reconoció un SKU/ISBN o número de orden válido en ese código.');
        return;
      }

      stopCamera();
      if (renderResult) {
        setDetected({ target, rawText });
        return;
      }
      if (onDetected) {
        const errorMessage = onDetected(target, rawText);
        if (typeof errorMessage === 'string' && errorMessage) {
          setParseError(errorMessage);
        }
      }
    },
    [onDetected, renderResult, stopCamera]
  );

  useEffect(() => {
    if (!cameraActive || !open) return;
    let cancelled = false;

    const scanFrame = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (code?.data) {
            handleDecodedText(code.data);
            return;
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    };

    rafRef.current = requestAnimationFrame(scanFrame);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraActive, handleDecodedText, open]);

  async function startCamera() {
    setCameraError(null);
    setParseError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Este navegador no habilitó acceso a la cámara. Podés subir una imagen QR o ingresar el código manualmente.'
      );
      return;
    }

    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      stopCamera();
      setCameraError(
        'No se pudo iniciar la cámara (permiso denegado o dispositivo ocupado). Usá una imagen o carga manual.'
      );
    } finally {
      setCameraStarting(false);
    }
  }

  function handleImageUpload(file: File | undefined) {
    if (!file) return;
    setParseError(null);
    setCameraError(null);

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const maxSide = 1200;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setParseError('No se pudo leer la imagen seleccionada.');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!code?.data) {
          setParseError('No detectamos un código QR legible en esa imagen.');
          return;
        }
        handleDecodedText(code.data);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setParseError('No pudimos abrir el archivo de imagen.');
    };
    img.src = objectUrl;
  }

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    handleDecodedText(manualInput);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar escáner QR"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFECE5]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-8">
          <h3 className="font-display text-lg font-semibold text-[#141413]">{title}</h3>
          <p className="mt-1 text-xs text-[#57534E]">{subtitle}</p>
        </div>

        {detected && renderResult ? (
          <div className="mt-4">
            {renderResult(detected.target, detected.rawText, () => {
              setDetected(null);
              setManualInput('');
              setParseError(null);
            })}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="overflow-hidden rounded-xl border border-[#E7E5E0] bg-white p-3">
              <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg bg-[#EFECE5]">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={cameraActive ? 'h-full w-full object-cover' : 'hidden'}
                />
                {!cameraActive && (
                  <div className="flex flex-col items-center gap-2 px-4 text-center text-xs text-[#57534E]">
                    <QrCode className="h-9 w-9 text-[#1B4332]" aria-hidden="true" />
                    <p>Activá la cámara para leer etiquetas QR al instante o cargá una imagen.</p>
                  </div>
                )}
              </div>
              <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

              <div className="mt-3 flex flex-wrap gap-2">
                {cameraActive ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                  >
                    <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Detener cámara
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={startCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#143326] disabled:opacity-60"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    {cameraStarting ? 'Iniciando cámara...' : 'Usar cámara'}
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleImageUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#EFECE5]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Subir imagen QR
                </button>
              </div>

              {cameraError && (
                <p role="alert" className="mt-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                  {cameraError}
                </p>
              )}
            </div>

            <form onSubmit={handleManualSubmit} className="space-y-2 rounded-xl border border-[#E7E5E0] bg-white p-3.5">
              <label htmlFor="qr-manual-input" className="block text-xs font-medium text-[#57534E]">
                Lectura manual o pistola USB
              </label>
              <div className="flex gap-2">
                <input
                  id="qr-manual-input"
                  type="text"
                  value={manualInput}
                  onChange={(e) => {
                    setManualInput(e.target.value);
                    setParseError(null);
                  }}
                  placeholder={placeholder}
                  className="flex-1 rounded-lg border border-[#D6D3CD] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#141413] focus:border-[#1B4332] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#141413] px-4 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap shrink-0"
                >
                  Buscar
                </button>
              </div>
              {parseError && (
                <p role="alert" className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                  {parseError}
                </p>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

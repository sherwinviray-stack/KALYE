import { useEffect, useRef, useState } from 'react';
import { Camera, Check, RefreshCw, Upload, X } from 'lucide-react';
import type { CaptureSource } from '../types/shop';
import { formatDateTimeMnl } from '../lib/operations';

interface CameraCaptureModalProps {
  title: string;
  subtitle?: string;
  employeeName: string;
  onClose: () => void;
  onConfirm: (dataUrl: string, source: CaptureSource) => void;
}

export function CameraCaptureModal({
  title,
  subtitle,
  employeeName,
  onClose,
  onConfirm,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraState, setCameraState] = useState<'loading' | 'live' | 'unavailable'>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [capturedUrl, setCapturedUrl] = useState<string>('');
  const [source, setSource] = useState<CaptureSource>('camera');

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const startCamera = async () => {
    setCameraState('loading');
    setErrorMsg('');
    stopStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('unavailable');
      setErrorMsg('Live camera access is unavailable in this browser environment. Upload a verification photo below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('live');
    } catch {
      setCameraState('unavailable');
      setErrorMsg('Camera permission was denied or no webcam was detected. You can upload a photo directly from your device instead.');
    }
  };

  useEffect(() => {
    startCamera();
    return () => stopStream();
  }, []);

  const captureFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const w = 360;
    const h = Math.round((video.videoHeight / (video.videoWidth || 1)) * w) || 270;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    ctx.fillStyle = 'rgba(34, 41, 35, 0.85)';
    ctx.fillRect(0, h - 24, w, 24);
    ctx.fillStyle = '#F2E9DC';
    ctx.font = '11px monospace';
    ctx.fillText(`${employeeName.toUpperCase()} · ${formatDateTimeMnl()}`, 8, h - 8);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    setCapturedUrl(dataUrl);
    setSource('camera');
    stopStream();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = Math.min(360, img.width);
        const h = Math.round((img.height / (img.width || 1)) * w);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        setCapturedUrl(dataUrl);
        setSource('upload');
        stopStream();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedUrl('');
    startCamera();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141915]/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="parchment-slip w-full max-w-lg overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#D9CEBF]">
          <div>
            <h2 className="text-lg font-semibold font-display text-[#211B16]">{title}</h2>
            {subtitle && <p className="text-xs text-[#6E5F52] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera modal"
            className="p-1.5 text-[#6E5F52] hover:text-[#211B16] hover:bg-[#E7DCCB] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="relative bg-[#1B211C] border border-[#D9CEBF] overflow-hidden aspect-[4/3] flex items-center justify-center">
            {capturedUrl ? (
              <img
                src={capturedUrl}
                alt="Captured verification preview"
                className="w-full h-full object-cover"
              />
            ) : cameraState === 'unavailable' ? (
              <div className="text-center px-6 py-8 text-[#D7CABB] space-y-3">
                <Camera className="w-8 h-8 mx-auto text-[#A3704C]" />
                <p className="text-xs leading-relaxed max-w-sm mx-auto">{errorMsg}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[rgba(242,233,220,0.25)] text-[#F2E9DC] text-xs font-medium hover:bg-[#2B332C] transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Camera
                  </button>
                  <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#F2E9DC] text-[#261F1A] text-xs font-semibold cursor-pointer hover:bg-white transition-colors">
                    <Upload className="w-3.5 h-3.5 text-[#A3704C]" />
                    Select or Capture Photo
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                {cameraState === 'loading' && (
                  <p className="absolute font-mono text-xs text-[#D7CABB]">Starting device camera...</p>
                )}
              </>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#594D43] hover:text-[#211B16] cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#A3704C]" />
              Upload photo instead
              <input
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            <div className="flex items-center gap-2">
              {capturedUrl ? (
                <>
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#261F1A] border border-[#D9CEBF] bg-white hover:bg-[#FAF7F0] transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#A3704C]" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={() => onConfirm(capturedUrl, source)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F9F6F0] bg-[#2D3E30] border border-[#1A261C] hover:bg-[#233226] transition-colors whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5 text-[#E2B588]" />
                    Confirm Photo
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={cameraState !== 'live'}
                  onClick={captureFrame}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F9F6F0] bg-[#2D3E30] border border-[#1A261C] hover:bg-[#233226] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5 text-[#E2B588]" />
                  Take Photo
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Camera,
  CameraOff,
  Palette,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import { OdometerNumber, showVisualToast } from '../ui/LuxuryEffects';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { DailyPulseReport } from '../../lib/calculations/dailyPulse';
import {
  ELEMENT_EN_LABEL,
  evaluatePaletteHarmony,
  extractDominantPalette,
  loadSavedPalettes,
  saveElementPalettes,
  type ElementPaletteProfile,
  type ExtractedSwatch,
  type SavedElementPalette,
} from '../../lib/sensors/elementColorimetry';
import type { FiveElement } from '../../lib/calculations/calendar';
import type { Language, ScreenId, UserAccount } from '../../lib/types';

export function ElementLensScreen({
  lang,
  user,
  batTu,
  dailyPulse,
  onNavigate,
}: {
  lang: Language;
  user: UserAccount | null;
  batTu: BatTuChart | null;
  dailyPulse: DailyPulseReport | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [swatches, setSwatches] = useState<ExtractedSwatch[]>([]);
  const [previewLabel, setPreviewLabel] = useState<string>('');
  const [savedList, setSavedList] = useState<SavedElementPalette[]>(() => loadSavedPalettes(user?.id));

  const favorableElements: FiveElement[] | undefined = batTu?.dayMaster.favorableElements;
  const todayElement: FiveElement | null = dailyPulse?.dayStemElement ?? null;

  const profile: ElementPaletteProfile | null = useMemo(() => {
    if (swatches.length === 0) return null;
    return evaluatePaletteHarmony({ swatches, favorableElements, todayElement });
  }, [favorableElements, swatches, todayElement]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  const extractFromCanvas = useCallback((sourceLabel: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const extracted = extractDominantPalette(data, canvas.width, canvas.height, 3);
    if (extracted.length > 0) {
      setSwatches(extracted);
      setPreviewLabel(sourceLabel);
    }
  }, []);

  const toggleCamera = useCallback(async () => {
    if (cameraOn) {
      stopCamera();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showVisualToast({
        message: isVi ? 'Thiết bị chưa hỗ trợ camera — hãy dùng nút tải ảnh lên.' : 'Camera unavailable — use Upload Photo instead.',
        tone: 'gold',
      });
      return;
    }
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
      setCameraOn(true);
    } catch {
      stopCamera();
      showVisualToast({
        message: isVi ? 'Không thể mở camera — bạn có thể tải ảnh từ máy.' : 'Unable to open camera — you can upload a photo.',
        tone: 'gold',
      });
    }
  }, [cameraOn, isVi, stopCamera]);

  const captureFromCamera = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    extractFromCanvas(isVi ? 'Ảnh chụp trực tiếp' : 'Live camera capture');
    showVisualToast({ message: isVi ? 'Đã phân tích phổ màu Ngũ Hành!' : 'Extracted Five-Element palette!', tone: 'gold' });
  }, [extractFromCanvas, isVi]);

  const handleUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          extractFromCanvas(file.name.slice(0, 28));
          showVisualToast({ message: isVi ? 'Đã tách 3 gam màu chủ đạo trên thiết bị.' : 'Extracted top 3 dominant colors locally.', tone: 'gold' });
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    },
    [extractFromCanvas, isVi]
  );

  const handleSavePalette = () => {
    if (!profile) return;
    const entry: SavedElementPalette = {
      id: `el-${Date.now()}`,
      createdAt: new Date().toISOString(),
      label: previewLabel || (isVi ? 'Bảng màu đã quét' : 'Scanned Palette'),
      swatches: profile.swatches,
      dominantElement: profile.dominantElement,
      harmonyScore: profile.harmonyScore,
      accentHex: profile.accentRecommendation.hex,
    };
    setSavedList((prev) => {
      const next = [entry, ...prev].slice(0, 24);
      saveElementPalettes(next, user?.id);
      return next;
    });
    showVisualToast({ message: isVi ? 'Đã lưu bảng phối màu vào bộ sưu tập.' : 'Saved palette to your collection.', tone: 'gold' });
  };

  const handleDeleteSaved = (id: string) => {
    setSavedList((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveElementPalettes(next, user?.id);
      return next;
    });
  };

  return (
    <div className="space-y-6 pb-8">
      <SectionHeader
        eyebrow={isVi ? 'Phổ Màu Ngũ Hành · On-Device Colorimetry' : 'Five-Element Colorimetry · On-Device'}
        title={isVi ? 'Thấu Kính Ngũ Hành' : 'Five-Element Lens'}
        subtitle={
          isVi
            ? 'Hướng camera hoặc tải ảnh trang phục, phụ kiện, không gian làm việc để tách 3 gam màu chủ đạo, đối chiếu trực tiếp với Dụng Thần Bát Tự và gợi ý 1 màu nhấn cân bằng.'
            : 'Scan an outfit, accessory, or workspace photo to extract the top 3 dominant hues, score harmony with your balancing element, and receive one bridging accent recommendation.'
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Scanner Viewfinder */}
        <Panel className="space-y-4 border-[#D4AF37]/25 bg-gradient-to-br from-[#0A1020] to-[#060913] lg:col-span-6">
          <div className="relative flex h-[280px] items-center justify-center overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#050811]">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraOn ? 'block' : 'hidden'}`}
            />
            {cameraOn && (
              <div className="pointer-events-none absolute inset-[15%] rounded-2xl border-2 border-[#D4AF37]/70 shadow-[0_0_0_9999px_rgba(4,7,15,0.45)]" />
            )}
            {!cameraOn && (
              <div className="flex flex-col items-center gap-2.5 px-6 text-center">
                <Palette className="h-9 w-9 text-[#D4AF37]/70" aria-hidden="true" />
                <p className="text-sm font-medium text-[#F5F2EA]">
                  {isVi ? 'Sẵn sàng quét phổ màu thực' : 'Ready to Analyze Real Colors'}
                </p>
                <p className="max-w-xs text-xs text-slate-400">
                  {isVi
                    ? 'Ảnh được phân tích trực tiếp trên thiết bị và không bao giờ gửi ra ngoài.'
                    : 'Images stay 100% on your device and are never uploaded.'}
                </p>
              </div>
            )}
          </div>

          <canvas ref={canvasRef} width={160} height={120} className="hidden" />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={toggleCamera}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/55 bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/25"
            >
              {cameraOn ? <CameraOff className="h-4 w-4" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
              {cameraOn ? (isVi ? 'Đóng Camera' : 'Close Camera') : isVi ? 'Mở Camera' : 'Open Camera'}
            </button>

            {cameraOn && (
              <button
                type="button"
                onClick={captureFromCamera}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {isVi ? 'Phân tích khung hình' : 'Analyze Frame'}
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              <Upload className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
              {isVi ? 'Tải ảnh từ máy' : 'Upload Photo'}
            </button>
          </div>
        </Panel>

        {/* Extracted Palette & Harmony */}
        <Panel className="space-y-4 border-[#D4AF37]/25 lg:col-span-6">
          {!profile ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 text-center">
              <p className="font-display text-xl text-[#F5F2EA]">
                {isVi ? 'Chưa có mẫu màu nào được quét' : 'No Palette Scanned Yet'}
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-slate-400">
                {batTu
                  ? isVi
                    ? `Hồ sơ của bạn đang đối chiếu theo Dụng Thần: hành ${batTu.dayMaster.favorableElements.join(' / ')}.`
                    : `Ready to score harmony against your balancing elements: ${batTu.dayMaster.favorableElements.map((e) => ELEMENT_EN_LABEL[e]).join(' / ')}.`
                  : isVi
                    ? 'Nhập hồ sơ sinh để đối chiếu chính xác theo Dụng Thần Bát Tự (mặc định dùng hành ngày hôm nay).'
                    : 'Enter your birth profile for personalized Bat Tu matching (currently using today’s day element).'}
              </p>
              {!batTu && (
                <button
                  type="button"
                  onClick={() => onNavigate('birth-input')}
                  className="rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-1.5 text-xs text-[#F8E8B0] hover:bg-[#D4AF37]/20"
                >
                  {isVi ? 'Nhập thông tin sinh' : 'Enter Birth Profile'}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10.5px] uppercase tracking-[0.12em] text-slate-400">
                    {isVi ? 'Điểm hài hòa Ngũ Hành' : 'Five-Element Harmony'}
                  </p>
                  <p className="mt-1 font-display text-xl font-semibold text-[#F5F2EA]">
                    {isVi ? profile.harmonyVerdictVi : profile.harmonyVerdictEn}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {isVi
                      ? `Màu chủ đạo: hành ${profile.dominantElement} · Mục tiêu: hành ${profile.targetElement}`
                      : `Dominant: ${ELEMENT_EN_LABEL[profile.dominantElement]} · Target: ${ELEMENT_EN_LABEL[profile.targetElement]}`}
                  </p>
                </div>
                <div className="rounded-xl border border-[#D4AF37]/30 bg-[#060913]/80 px-4 py-2 text-center">
                  <p className="font-mono text-3xl font-semibold tabular-nums text-[#F8E8B0]">
                    <OdometerNumber value={String(profile.harmonyScore)} />
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">/100</p>
                </div>
              </div>

              {/* 3 Dominant Swatches */}
              <div className="grid grid-cols-3 gap-2.5">
                {profile.swatches.map((sw, idx) => (
                  <div key={`${sw.hex}-${idx}`} className="overflow-hidden rounded-xl border border-white/10 bg-[#060913]/80">
                    <div className="h-14 w-full" style={{ backgroundColor: sw.hex }} />
                    <div className="p-2.5">
                      <p className="font-mono text-xs font-semibold text-[#F5F2EA]">{sw.hex}</p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#E5C76B]">
                        {isVi ? sw.element : sw.elementEn} · {sw.ratioPct}%
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {isVi ? sw.toneLabelVi : sw.toneLabelEn}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Bridging Accent Recommendation */}
              <div className="flex items-center gap-3 rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.07] p-3">
                <div
                  className="h-12 w-12 shrink-0 rounded-xl border border-white/20 shadow-inner"
                  style={{ backgroundColor: profile.accentRecommendation.hex }}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[#F8E8B0]">
                    {isVi
                      ? `Màu nhấn gợi ý: ${profile.accentRecommendation.nameVi}`
                      : `Accent suggestion: ${profile.accentRecommendation.nameEn}`}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                    {isVi ? profile.accentRecommendation.reasonVi : profile.accentRecommendation.reasonEn}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSavePalette}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/25"
              >
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                {isVi ? 'Lưu bảng phối màu này' : 'Save This Palette'}
              </button>
            </>
          )}
        </Panel>
      </div>

      {/* Saved Collection */}
      <Panel className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
          {isVi ? 'Bộ sưu tập bảng màu đã lưu' : 'Saved Element Palettes'}
        </h3>
        {savedList.length === 0 ? (
          <p className="text-xs text-slate-400">
            {isVi
              ? 'Lưu những bộ màu bạn thích để tra cứu nhanh trước các buổi gặp mặt quan trọng.'
              : 'Save favorite palettes for quick reference before important meetings.'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedList.map((item) => (
              <div key={item.id} className="rounded-xl border border-white/10 bg-[#060913]/75 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-medium text-[#F5F2EA]">{item.label}</p>
                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(item.id)}
                    aria-label={isVi ? 'Xóa bảng màu' : 'Delete palette'}
                    className="rounded p-1 text-slate-500 hover:bg-white/5 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="mt-2 flex h-7 overflow-hidden rounded-lg border border-white/10">
                  {item.swatches.map((sw, idx) => (
                    <div key={idx} style={{ backgroundColor: sw.hex, flex: sw.ratioPct || 1 }} title={sw.hex} />
                  ))}
                  <div className="w-5 border-l border-white/25" style={{ backgroundColor: item.accentHex }} title="Accent" />
                </div>
                <p className="mt-2 font-mono text-[10.5px] text-slate-400">
                  {isVi ? item.dominantElement : ELEMENT_EN_LABEL[item.dominantElement]} · {item.harmonyScore}/100
                </p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

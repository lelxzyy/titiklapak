"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Download,
  Film,
  ImagePlus,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
} from "lucide-react";
import {
  REEL_BGM_URL,
  REEL_DURATION_SECONDS,
  REEL_HEIGHT,
  REEL_TEMPLATES,
  REEL_WIDTH,
  recordQuestReelVideo,
  renderEditorialPoster,
  renderPosterToBlob,
  renderReelFrame,
  type RecordedVideoResult,
  type ReelPhotoItem,
  type ReelRenderPayload,
  type ReelStampItem,
  type ReelTemplateId,
} from "@/lib/quest-reel-renderer";

interface UploadedPhotoState {
  id: string;
  previewUrl: string;
  image: HTMLImageElement;
  caption: string;
  boothLabel: string;
}

const MAX_PHOTOS = 4;
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per foto

function loadImageFromFile(
  file: File
): Promise<{ url: string; image: HTMLImageElement }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => resolve({ url, image: img });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gagal membaca gambar."));
    };
    img.src = url;
  });
}

function triggerDownload(href: string, fileName: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** Header langkah bernomor yang tegas & mudah dipindai (kontras jelas dengan label field di bawahnya). */
function StudioStepHeading({
  step,
  title,
  meta,
  action,
}: {
  step: number;
  title: string;
  meta?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 pb-1">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-7 h-7 rounded-full bg-sun border-2 border-ink text-ink text-xs font-black grid place-items-center shadow-[0_2px_0_#17352b] shrink-0">
          {step}
        </span>
        <h3 className="font-display text-base sm:text-lg font-black text-ink tracking-tight truncate">
          {title}
        </h3>
        {meta && (
          <span className="rounded-full bg-paper-2 border border-line px-2 py-0.5 text-[11px] font-bold text-ink-2 shrink-0">
            {meta}
          </span>
        )}
      </div>
      {action}
    </div>
  );
}

export function QuestReelStudio({
  lang,
  badgeTitle,
  defaultExplorerName,
  defaultLocationLabel = "Sunmor Jogja",
  collectedCount,
  totalZones,
  stamps,
}: {
  lang: "id" | "en";
  badgeTitle: string;
  defaultExplorerName: string;
  defaultLocationLabel?: string;
  collectedCount: number;
  totalZones: number;
  stamps: ReelStampItem[];
}) {
  const isEn = lang === "en";
  const [templateId, setTemplateId] = useState<ReelTemplateId>("scrapbook-3d");
  const [previewMode, setPreviewMode] = useState<"video" | "poster">("video");
  const [explorerName, setExplorerName] = useState(defaultExplorerName);
  const [locationLabel, setLocationLabel] = useState(defaultLocationLabel);
  const [prevDefaultLoc, setPrevDefaultLoc] = useState(defaultLocationLabel);
  if (prevDefaultLoc !== defaultLocationLabel) {
    setPrevDefaultLoc(defaultLocationLabel);
    setLocationLabel(defaultLocationLabel);
  }
  const [photos, setPhotos] = useState<UploadedPhotoState[]>([]);
  const [withMusic, setWithMusic] = useState(true);

  // Live preview playback + audio preview toggle
  const [isPlaying, setIsPlaying] = useState(true);
  const [previewAudioOn, setPreviewAudioOn] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const playheadRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Export states
  const [posterBusy, setPosterBusy] = useState(false);
  const [posterDone, setPosterDone] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoDownloadedToast, setVideoDownloadedToast] = useState(false);
  const [recordedVideo, setRecordedVideo] = useState<RecordedVideoResult | null>(
    null
  );
  const [studioError, setStudioError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const dateLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(isEn ? "en-US" : "id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
        .format(new Date())
        .toUpperCase();
    } catch {
      return "SUNMOR JOGJA";
    }
  }, [isEn]);

  const payload: ReelRenderPayload = useMemo(
    () => ({
      templateId,
      lang,
      badgeTitle,
      explorerName: explorerName.trim() || defaultExplorerName,
      collectedCount,
      totalZones,
      dateLabel,
      locationLabel: locationLabel.trim() || "Sunmor Jogja",
      stamps,
      photos: photos.map<ReelPhotoItem>((p) => ({
        id: p.id,
        image: p.image,
        caption: p.caption,
        boothLabel: p.boothLabel,
      })),
    }),
    [
      templateId,
      lang,
      badgeTitle,
      explorerName,
      defaultExplorerName,
      collectedCount,
      totalZones,
      dateLabel,
      locationLabel,
      stamps,
      photos,
    ]
  );

  // Cleanup uploaded photo object URLs & recorded video URL on unmount
  const photosRef = useRef<UploadedPhotoState[]>([]);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  const recordedVideoRef = useRef<RecordedVideoResult | null>(null);
  useEffect(() => {
    recordedVideoRef.current = recordedVideo;
  }, [recordedVideo]);

  const invalidateRecordedVideo = useCallback(() => {
    setRecordedVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      for (const p of photosRef.current) {
        URL.revokeObjectURL(p.previewUrl);
      }
      if (recordedVideoRef.current) {
        URL.revokeObjectURL(recordedVideoRef.current.url);
      }
    };
  }, []);

  // Sinkronkan audio pratinjau dengan status Play / Pause / Mute
  useEffect(() => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    if (previewMode === "video" && isPlaying && previewAudioOn && withMusic) {
      if (Math.abs(audio.currentTime - playheadRef.current) > 0.25) {
        audio.currentTime = Math.min(playheadRef.current, REEL_DURATION_SECONDS - 0.1);
      }
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [previewMode, isPlaying, previewAudioOn, withMusic]);

  // Render live interactive preview canvas (540×960 crisp preview)
  const paintPreviewAt = useCallback(
    (timeSec: number) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
      if (previewMode === "poster") {
        renderEditorialPoster(ctx, payload);
      } else {
        renderReelFrame(ctx, payload, timeSec);
      }
      ctx.restore();
    },
    [payload, previewMode]
  );

  useEffect(() => {
    if (previewMode === "poster") {
      paintPreviewAt(0);
      return;
    }

    if (!isPlaying) {
      paintPreviewAt(playheadRef.current);
      return;
    }

    let rafId = 0;
    let lastMs = performance.now();
    let uiSyncAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastMs) / 1000);
      lastMs = now;

      const audio = previewAudioRef.current;
      if (
        audio &&
        previewAudioOn &&
        withMusic &&
        !audio.paused &&
        Number.isFinite(audio.currentTime)
      ) {
        // Kunci playhead tepat ke posisi audio agar beat 123.5 BPM 100% sinkron saat preview!
        if (audio.currentTime >= REEL_DURATION_SECONDS) {
          audio.currentTime = 0;
          playheadRef.current = 0;
        } else {
          playheadRef.current = audio.currentTime;
        }
      } else {
        playheadRef.current =
          (playheadRef.current + dt) % REEL_DURATION_SECONDS;
      }

      paintPreviewAt(playheadRef.current);

      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.1) {
        uiSyncAccum = 0;
        setPlayheadSec(playheadRef.current);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, previewMode, previewAudioOn, withMusic, paintPreviewAt]);

  async function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return;
    setStudioError(null);

    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setStudioError(
        isEn
          ? `Maximum ${MAX_PHOTOS} snack photos reached. Remove one to add another.`
          : `Maksimal ${MAX_PHOTOS} foto jajanan. Hapus salah satu jika ingin mengganti.`
      );
      return;
    }

    const picked = Array.from(files).slice(0, remaining);
    const added: UploadedPhotoState[] = [];

    for (const file of picked) {
      if (!file.type.startsWith("image/")) {
        setStudioError(
          isEn
            ? "Please select image files only."
            : "Pilih file gambar saja."
        );
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setStudioError(
          isEn
            ? "Each photo must be under 10 MB."
            : "Ukuran tiap foto maksimal 10 MB."
        );
        continue;
      }
      try {
        const { url, image } = await loadImageFromFile(file);
        const idx = photos.length + added.length + 1;
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          previewUrl: url,
          image,
          caption: isEn ? `Sunmor Bite #${idx}` : `Jajanan Sunmor #${idx}`,
          boothLabel: locationLabel || "Sunmor Jogja",
        });
      } catch {
        setStudioError(
          isEn
            ? "One of the selected images could not be opened."
            : "Salah satu foto tidak bisa dibaca browser."
        );
      }
    }

    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added]);
      invalidateRecordedVideo();
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function removePhoto(id: string) {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
    invalidateRecordedVideo();
  }

  function updatePhotoCaption(id: string, caption: string) {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, caption: caption.slice(0, 36) } : p))
    );
    invalidateRecordedVideo();
  }

  async function handleDownloadPoster() {
    if (posterBusy) return;
    setPosterBusy(true);
    setStudioError(null);
    try {
      const { url, fileName } = await renderPosterToBlob(payload);
      triggerDownload(url, fileName);
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      setPosterDone(true);
      setTimeout(() => setPosterDone(false), 2600);
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : "Gagal membuat poster."
      );
    } finally {
      setPosterBusy(false);
    }
  }

  async function handleDownloadVideo() {
    if (videoBusy) return;

    if (recordedVideo) {
      triggerDownload(recordedVideo.url, recordedVideo.fileName);
      setVideoDownloadedToast(true);
      setTimeout(() => setVideoDownloadedToast(false), 2800);
      return;
    }

    // Hentikan sementara suara preview agar tidak dobel saat ekspor
    previewAudioRef.current?.pause();
    setPreviewAudioOn(false);

    setVideoBusy(true);
    setVideoProgress(0);
    setStudioError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await recordQuestReelVideo(payload, {
        withMusic,
        onProgress: (pct) => setVideoProgress(pct),
        signal: controller.signal,
      });
      setRecordedVideo(result);
      triggerDownload(result.url, result.fileName);
      setVideoDownloadedToast(true);
      setTimeout(() => setVideoDownloadedToast(false), 3200);
    } catch (err) {
      setStudioError(
        err instanceof Error
          ? err.message
          : isEn
          ? "Video could not be created in this browser. You can still download the Poster."
          : "Video belum bisa dibuat di browser ini. Kamu tetap bisa mengunduh Posternya."
      );
    } finally {
      setVideoBusy(false);
      abortRef.current = null;
    }
  }

  async function handleShareVideo() {
    if (!recordedVideo) return;
    try {
      const file = new File([recordedVideo.blob], recordedVideo.fileName, {
        type: recordedVideo.mimeType,
      });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `TitikLapak · ${badgeTitle}`,
          text: isEn
            ? `My Jogja Sunmor Pasar Quest reel (${collectedCount}/${totalZones} booths) on titiklapak.com`
            : `Reel Pasar Quest Sunmor Jogja (${collectedCount}/${totalZones} stand) di titiklapak.com`,
          files: [file],
        });
        return;
      }
      triggerDownload(recordedVideo.url, recordedVideo.fileName);
    } catch {
      // user cancelled share sheet
    }
  }

  return (
    <section
      aria-labelledby="quest-studio-heading"
      className="bg-card border-2 border-ink rounded-3xl shadow-[0_5px_0_#17352b] p-5 sm:p-7 space-y-6"
    >
      {/* Hidden synced BGM element for live preview */}
      <audio ref={previewAudioRef} src={REEL_BGM_URL} preload="auto" loop />

      {/* Clean Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-dashed border-line">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-brick">
            {isEn ? "STORY STUDIO" : "STUDIO KONTEN"}
          </p>
          <h2
            id="quest-studio-heading"
            className="font-display text-2xl sm:text-3xl font-black tracking-tight text-ink"
          >
            {isEn
              ? "Download Your Stamp Poster or Video"
              : "Unduh Poster Stempel & Video Jajanan"}
          </h2>
          <p className="text-xs sm:text-sm text-ink-2 max-w-2xl leading-relaxed">
            {isEn
              ? "Pick a template, add up to 4 snack photos, then download as a Poster or Video."
              : "Pilih template, tambahkan foto jajananmu, lalu unduh sebagai Poster atau Video."}
          </p>
        </div>

        {/* Toggle Preview Mode */}
        <div
          role="group"
          aria-label={isEn ? "Preview mode" : "Mode pratinjau"}
          className="inline-flex items-center rounded-full border-2 border-ink bg-paper-2 p-0.5 self-start sm:self-auto shrink-0"
        >
          <button
            type="button"
            onClick={() => setPreviewMode("video")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
              previewMode === "video"
                ? "bg-ink text-white"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>{isEn ? "Video" : "Video"}</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode("poster")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
              previewMode === "poster"
                ? "bg-ink text-white"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>{isEn ? "Poster" : "Poster"}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* LEFT COLUMN: Highlighted Numbered Steps */}
        <div className="min-w-0 lg:col-span-7 space-y-6">
          {/* STEP 1: Template Selector */}
          <div className="space-y-3">
            <StudioStepHeading
              step={1}
              title={isEn ? "Choose Template" : "Pilih Template"}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {REEL_TEMPLATES.map((tpl) => {
                const active = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setTemplateId(tpl.id);
                      invalidateRecordedVideo();
                    }}
                    className={`text-left rounded-2xl border-2 p-3 transition-all cursor-pointer space-y-1.5 ${
                      active
                        ? "border-ink bg-paper shadow-[0_3px_0_#17352b]"
                        : "border-line bg-paper-2 hover:border-ink/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="w-6 h-6 rounded-lg border-2 border-ink shrink-0"
                        style={{ backgroundColor: tpl.bgPreview }}
                      />
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-black tracking-wider text-white"
                        style={{ backgroundColor: tpl.accent }}
                      >
                        {tpl.badgeText}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-ink leading-tight">
                      {isEn ? tpl.nameEn : tpl.nameId}
                    </p>
                    <p className="text-[11px] text-ink-2 leading-snug line-clamp-2">
                      {isEn ? tpl.subtitleEn : tpl.subtitleId}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 2: Upload Foto Jajanan (1-4 foto) */}
          <div className="pt-5 border-t border-dashed border-line space-y-3">
            <StudioStepHeading
              step={2}
              title={isEn ? "Upload Snack Photos" : "Unggah Foto Jajanan"}
              meta={`${photos.length}/${MAX_PHOTOS}`}
              action={
                photos.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      for (const p of photos) URL.revokeObjectURL(p.previewUrl);
                      setPhotos([]);
                      invalidateRecordedVideo();
                    }}
                    className="text-xs font-extrabold text-brick hover:underline cursor-pointer shrink-0"
                  >
                    {isEn ? "Clear all" : "Hapus semua"}
                  </button>
                ) : undefined
              }
            />

            <input
              ref={fileInputRef}
              id="quest-snack-upload"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => handleFileSelect(e.target.files)}
              className="sr-only"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={photos.length >= MAX_PHOTOS}
              className="w-full rounded-2xl border-2 border-dashed border-ink/45 bg-paper-2 hover:bg-paper hover:border-ink px-4 py-4 flex flex-col sm:flex-row items-center justify-center gap-3 text-center sm:text-left transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
            >
              <span className="w-10 h-10 rounded-full bg-sun border-2 border-ink grid place-items-center shrink-0">
                <ImagePlus className="w-5 h-5 text-ink" />
              </span>
              <span className="space-y-0.5">
                <span className="block text-sm font-extrabold text-ink">
                  {photos.length >= MAX_PHOTOS
                    ? isEn
                      ? "4 snack photos ready!"
                      : "4 foto jajanan sudah siap!"
                    : isEn
                    ? "Tap to add photos of your Sunmor food & drinks"
                    : "Klik untuk unggah foto jajanan / minuman Sunmor"}
                </span>
                <span className="block text-xs text-ink-2">
                  {isEn
                    ? "Optional · Up to 4 photos from gallery"
                    : "Opsional · Maks. 4 foto dari galeri"}
                </span>
              </span>
            </button>

            {photos.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {photos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="rounded-2xl border border-line bg-paper p-2.5 flex items-center gap-2.5"
                  >
                    <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-ink/30 shrink-0 bg-paper-2">
                      <Image
                        src={photo.previewUrl}
                        alt={photo.caption}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <label
                        htmlFor={`caption-${photo.id}`}
                        className="block text-[10px] font-bold uppercase tracking-wider text-ink-2"
                      >
                        {isEn ? `Caption #${idx + 1}` : `Judul Foto #${idx + 1}`}
                      </label>
                      <input
                        id={`caption-${photo.id}`}
                        type="text"
                        value={photo.caption}
                        onChange={(e) =>
                          updatePhotoCaption(photo.id, e.target.value)
                        }
                        maxLength={36}
                        placeholder={isEn ? "Snack name..." : "Nama jajanan..."}
                        className="w-full h-8 px-2.5 rounded-lg border border-line bg-card text-xs font-semibold text-ink focus:outline-none focus:border-leaf"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removePhoto(photo.id)}
                      aria-label={isEn ? "Remove photo" : "Hapus foto"}
                      className="p-1.5 rounded-lg text-ink-2 hover:text-brick hover:bg-[#f8e2dc] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* STEP 3: Personalize Name, Area & Audio (audio hanya untuk mode Video) */}
          <div className="pt-5 border-t border-dashed border-line space-y-3">
            <StudioStepHeading
              step={3}
              title={
                previewMode === "video"
                  ? isEn
                    ? "Name, Area & Music"
                    : "Nama, Kawasan & Musik"
                  : isEn
                  ? "Name & Area"
                  : "Nama & Kawasan"
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="quest-explorer-name"
                  className="block text-xs font-semibold text-ink-2 mb-1.5"
                >
                  {isEn ? "Explorer Name / Handle" : "Nama Penjelajah / Akun IG"}
                </label>
                <input
                  id="quest-explorer-name"
                  type="text"
                  value={explorerName}
                  onChange={(e) => {
                    setExplorerName(e.target.value.slice(0, 26));
                    invalidateRecordedVideo();
                  }}
                  placeholder={isEn ? "Your name or @handle" : "Nama atau @akunmu"}
                  className="w-full h-10 px-3.5 rounded-xl border-2 border-line bg-paper-2 text-sm font-semibold text-ink focus:outline-none focus:border-leaf"
                />
              </div>
              <div>
                <label
                  htmlFor="quest-location-label"
                  className="block text-xs font-semibold text-ink-2 mb-1.5"
                >
                  {isEn ? "Sunmor Area Label" : "Label Kawasan Sunmor"}
                </label>
                <select
                  id="quest-location-label"
                  value={locationLabel}
                  onChange={(e) => {
                    setLocationLabel(e.target.value);
                    invalidateRecordedVideo();
                  }}
                  className="w-full h-10 px-3.5 rounded-xl border-2 border-line bg-paper-2 text-sm font-semibold text-ink focus:outline-none focus:border-leaf cursor-pointer"
                >
                  <option value="Sunmor Jogja">Sunmor Jogja</option>
                  <option value="Sunmor UGM">Sunmor UGM</option>
                  <option value="Sunmor Maguwoharjo">Sunmor Maguwoharjo</option>
                  <option value="Sunmor SSA Bantul">Sunmor SSA Bantul</option>
                  <option value="Jl. Jend. Sudirman (Bethesda)">Jl. Jend. Sudirman (Bethesda)</option>
                  <option value="Malioboro – Titik Nol">Malioboro – Titik Nol</option>
                  <option value="Sunmor Denggung">Sunmor Denggung</option>
                </select>
              </div>
            </div>

            {previewMode === "video" && (
              <button
                type="button"
                onClick={() => {
                  setWithMusic((v) => !v);
                  invalidateRecordedVideo();
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  withMusic
                    ? "border-ink bg-paper text-ink"
                    : "border-line bg-paper-2 text-ink-2"
                }`}
              >
                {withMusic ? (
                  <Music className="w-3.5 h-3.5 text-brick" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>
                  {withMusic
                    ? isEn
                      ? "Background Music: On"
                      : "Musik Latar: Aktif"
                    : isEn
                    ? "Background Music: Off"
                    : "Musik Latar: Mati"}
                </span>
              </button>
            )}
          </div>

          {/* Rendered Video Playback Card (after export, mode Video) */}
          {previewMode === "video" && recordedVideo && (
            <div className="rounded-2xl border-2 border-ink bg-paper p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-leaf">
                  <CheckCircle2 className="w-4 h-4" />
                  {isEn ? "Video ready" : "Video siap"}
                </span>
                <span className="text-[11px] font-bold text-ink-2">
                  {(recordedVideo.blob.size / (1024 * 1024)).toFixed(1)} MB
                </span>
              </div>

              <video
                src={recordedVideo.url}
                controls
                playsInline
                loop
                className="w-full max-h-[300px] rounded-xl border border-ink/30 bg-ink object-contain"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(recordedVideo.url, recordedVideo.fileName)
                  }
                  className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 rounded-full bg-leaf text-white border-2 border-ink px-4 py-2 text-xs font-extrabold uppercase tracking-wider hover:bg-ink cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {isEn ? "Download Again" : "Unduh Ulang"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleShareVideo}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full bg-card text-ink border-2 border-ink px-4 py-2 text-xs font-extrabold uppercase tracking-wider hover:bg-sun cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{isEn ? "Share" : "Bagikan"}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live 9:16 Preview + Audio Preview + Direct Download Buttons */}
        <div className="min-w-0 lg:col-span-5 flex flex-col items-center space-y-3.5">
          <div className="w-full max-w-[300px] sm:max-w-[320px] rounded-[28px] border-2 border-ink bg-ink p-2 shadow-[0_8px_24px_rgba(23,53,43,0.22)]">
            <div className="relative w-full aspect-[9/16] rounded-[20px] overflow-hidden bg-paper">
              <canvas
                ref={previewCanvasRef}
                width={REEL_WIDTH / 2}
                height={REEL_HEIGHT / 2}
                className="w-full h-full block"
              />
            </div>
          </div>

          {/* Preview Playback & Sound Controls */}
          {previewMode === "video" && (
            <div className="w-full max-w-[320px] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    aria-label={isPlaying ? "Pause" : "Play"}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-paper-2 hover:bg-sun px-3 py-1 text-xs font-extrabold text-ink cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>{isEn ? "Pause" : "Jeda"}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>{isEn ? "Play" : "Putar"}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playheadRef.current = 0;
                      setPlayheadSec(0);
                      if (previewAudioRef.current) {
                        previewAudioRef.current.currentTime = 0;
                      }
                      setIsPlaying(true);
                      paintPreviewAt(0);
                    }}
                    aria-label={isEn ? "Replay" : "Ulangi"}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-card hover:border-ink px-2.5 py-1 text-xs font-bold text-ink-2 hover:text-ink cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  {withMusic && (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewAudioOn((prev) => {
                          const next = !prev;
                          if (next && !isPlaying) setIsPlaying(true);
                          return next;
                        });
                      }}
                      aria-label={
                        previewAudioOn
                          ? isEn
                            ? "Mute preview audio"
                            : "Matikan suara pratinjau"
                          : isEn
                          ? "Unmute preview audio"
                          : "Dengar musik pratinjau"
                      }
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors ${
                        previewAudioOn
                          ? "border-ink bg-sun text-ink"
                          : "border-line bg-card text-ink-2 hover:border-ink hover:text-ink"
                      }`}
                    >
                      {previewAudioOn ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
                <span className="text-[11px] font-bold text-ink-2 tabular-nums">
                  {playheadSec.toFixed(1)}s / {REEL_DURATION_SECONDS.toFixed(0)}s
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={REEL_DURATION_SECONDS}
                step={0.05}
                value={playheadSec}
                aria-label={isEn ? "Timeline scrubber" : "Geser durasi video"}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  playheadRef.current = v;
                  setPlayheadSec(v);
                  if (previewAudioRef.current) {
                    previewAudioRef.current.currentTime = Math.min(
                      v,
                      REEL_DURATION_SECONDS - 0.1
                    );
                  }
                  setIsPlaying(false);
                  paintPreviewAt(v);
                }}
                className="w-full accent-[#17624A] cursor-pointer"
              />
            </div>
          )}

          {/* Tombol Unduh Sesuai Tab Aktif (Video atau Poster) */}
          <div className="w-full max-w-[320px] space-y-2.5 pt-1">
            {previewMode === "video" ? (
              <>
                <button
                  type="button"
                  onClick={handleDownloadVideo}
                  disabled={videoBusy}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-brick text-white border-2 border-ink px-5 py-2.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider shadow-[0_3px_0_#17352b] hover:bg-ink active:translate-y-px transition-all cursor-pointer disabled:opacity-65"
                >
                  {videoBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : videoDownloadedToast ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {videoBusy
                      ? isEn
                        ? `Preparing Video ${videoProgress}%...`
                        : `Menyiapkan Video ${videoProgress}%...`
                      : videoDownloadedToast
                      ? isEn
                        ? "Video Downloaded!"
                        : "Video Terunduh!"
                      : isEn
                      ? "Download Video"
                      : "Unduh Video"}
                  </span>
                </button>

                {videoBusy && (
                  <div className="space-y-1">
                    <div className="w-full h-2 rounded-full bg-paper-2 border border-ink/25 overflow-hidden">
                      <div
                        className="h-full bg-brick transition-all duration-150"
                        style={{ width: `${videoProgress}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-ink-2 text-center">
                      {isEn
                        ? "Download starts automatically when ready."
                        : "Unduhan dimulai otomatis setelah selesai."}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={handleDownloadPoster}
                disabled={posterBusy}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-5 py-2.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider shadow-[0_3px_0_#17352b] hover:bg-paper active:translate-y-px transition-all cursor-pointer disabled:opacity-65"
              >
                {posterBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : posterDone ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-leaf" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {posterDone
                    ? isEn
                      ? "Poster Downloaded!"
                      : "Poster Terunduh!"
                    : isEn
                    ? "Download Poster"
                    : "Unduh Poster"}
                </span>
              </button>
            )}

            {studioError && (
              <p
                role="alert"
                className="text-xs font-semibold text-[#9b2c19] bg-[#f8e2dc] border border-brick/40 rounded-xl px-3 py-2 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-brick" />
                <span>{studioError}</span>
              </p>
            )}
          </div>

          <p className="text-[11px] text-ink-2 text-center max-w-[300px]">
            {isEn
              ? "Ready to share on IG Story, Reels & TikTok"
              : "Siap bagikan ke IG Story, Reels & TikTok"}
          </p>
        </div>
      </div>
    </section>
  );
}

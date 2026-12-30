/**
 * TitikLapak Pasar Quest — Client-Side Motion Reels & Editorial Poster Engine
 *
 * Terinspirasi dari kontrak desain MotionReelsStudio & disinkronkan presisi ke beat
 * backsound Sunmor (`/audio/sunmor-reel-bgm.mp3`, 123.5 BPM, bar = 1.943s, durasi 12.0s):
 * - Bar 1 (0.02s–1.96s)  : Hero Opener & Badge Reveal (4 beat: Pin -> Highlighter -> Nama -> Stats)
 * - Bar 2–4 (1.96s–7.79s): Showcase Foto Jajanan (drop/ganti foto tepat di beat & bar)
 * - Bar 5 (7.79s–9.74s)  : Paspor Stempel (1 stempel jatuh per ketukan beat)
 * - Bar 6 (9.74s–12.00s) : Outro Branded + kilau akor penutup di 11.68s
 *
 * 100% client-side (HTML5 Canvas + MediaRecorder + Web Audio API):
 * Nol beban server, nol storage cloud, 100% kompatibel dengan Vercel Free (Hobby).
 */

export type ReelTemplateId =
  | "scrapbook-3d"
  | "emerald-photobooth"
  | "sunmor-mograph";

export interface ReelTemplateMeta {
  id: ReelTemplateId;
  nameId: string;
  nameEn: string;
  subtitleId: string;
  subtitleEn: string;
  accent: string;
  bgPreview: string;
  badgeText: string;
}

export const REEL_TEMPLATES: ReelTemplateMeta[] = [
  {
    id: "scrapbook-3d",
    nameId: "Scrapbook Stempel",
    nameEn: "Stamp Scrapbook",
    subtitleId: "Gaya buku catatan, polaroid jajanan & stempel",
    subtitleEn: "Notebook style, snack polaroids & stamps",
    accent: "#C7432B",
    bgPreview: "#FAF5E6",
    badgeText: "SCRAPBOOK",
  },
  {
    id: "emerald-photobooth",
    nameId: "Photobooth Sunmor",
    nameEn: "Sunmor Photobooth",
    subtitleId: "Gaya rol film kamera bernuansa hijau",
    subtitleEn: "Emerald filmstrip camera style",
    accent: "#F2A81D",
    bgPreview: "#133026",
    badgeText: "PHOTOBOOTH",
  },
  {
    id: "sunmor-mograph",
    nameId: "Modern Kaca",
    nameEn: "Modern Glass",
    subtitleId: "Tampilan cerah modern dengan kartu foto elegan",
    subtitleEn: "Bright modern look with layered photo cards",
    accent: "#17624A",
    bgPreview: "#FDEBD2",
    badgeText: "MODERN",
  },
];

export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const REEL_FPS = 30;
export const REEL_DURATION_SECONDS = 12.0;
export const REEL_BGM_URL = "/audio/sunmor-reel-bgm.mp3";

/** Parameter beat grid hasil analisis onset `/audio/sunmor-reel-bgm.mp3`. */
export const REEL_BPM = 123.5;
export const REEL_BEAT_OFFSET = 0.02;
export const REEL_BEAT_SEC = 60 / REEL_BPM; // ~0.4858s per beat
export const REEL_BAR_SEC = REEL_BEAT_SEC * 4; // ~1.9433s per 4-beat bar

/** Timestamp eksak ketukan ke-k (0-indexed). */
export function beatTime(beatIndex: number): number {
  return REEL_BEAT_OFFSET + beatIndex * REEL_BEAT_SEC;
}

/** Pulsa halus 0..1 tepat di setiap ketukan beat (tanpa getaran kasar / jedag-jedug). */
export function beatPulse(t: number, beatsPerAccent = 1): number {
  if (t < REEL_BEAT_OFFSET || t > 11.9) return 0;
  const period = REEL_BEAT_SEC * beatsPerAccent;
  const phase = ((t - REEL_BEAT_OFFSET) % period) / period;
  return Math.exp(-phase * 7.5);
}

// Bar downbeats (123.5 BPM, phase 0.02s)
const B1 = beatTime(0); // 0.020s — Opener
const B2 = beatTime(4); // 1.963s — Showcase Jajanan masuk
const B3 = beatTime(8); // 3.907s — Showcase Bagian 2
const B4 = beatTime(12); // 5.850s — Showcase Bagian 3 / Highlight
const B5 = beatTime(16); // 7.793s — Paspor Stempel masuk (4 ketukan -> 4 stempel!)
const B6 = beatTime(20); // 9.737s — Finale & Logo Outro
const B_END_CHORD = beatTime(24); // 11.680s — Akor penutup + kilau akhir

export interface ReelStampItem {
  zoneCode: string;
  zoneName: string;
  collected: boolean;
  standCode?: string;
  standName?: string;
}

export interface ReelPhotoItem {
  id: string;
  image: HTMLImageElement;
  caption: string;
  boothLabel?: string;
}

export interface ReelRenderPayload {
  templateId: ReelTemplateId;
  lang: "id" | "en";
  badgeTitle: string;
  explorerName: string;
  collectedCount: number;
  totalZones: number;
  dateLabel: string;
  locationLabel: string;
  stamps: ReelStampItem[];
  photos: ReelPhotoItem[];
}

export interface SupportedVideoFormat {
  mimeType: string;
  extension: "mp4" | "webm";
}

const PREFERRED_VIDEO_AUDIO_MIMES: Array<{
  mimeType: string;
  extension: "mp4" | "webm";
  supportsAudio: boolean;
}> = [
  { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4", supportsAudio: true },
  { mimeType: "video/mp4", extension: "mp4", supportsAudio: true },
  { mimeType: "video/webm;codecs=vp9,opus", extension: "webm", supportsAudio: true },
  { mimeType: "video/webm;codecs=vp8,opus", extension: "webm", supportsAudio: true },
  { mimeType: "video/webm", extension: "webm", supportsAudio: true },
  { mimeType: "video/mp4;codecs=avc1", extension: "mp4", supportsAudio: false },
  { mimeType: "video/webm;codecs=vp9", extension: "webm", supportsAudio: false },
  { mimeType: "video/webm;codecs=vp8", extension: "webm", supportsAudio: false },
];

/** Memilih format MediaRecorder terbaik yang didukung browser (prioritas MP4 agar mudah di-upload ke IG/TikTok). */
export function pickSupportedVideoMime(
  isTypeSupported?: (mime: string) => boolean,
  requireAudio = false
): (SupportedVideoFormat & { supportsAudio: boolean }) | null {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== "undefined" &&
    typeof MediaRecorder.isTypeSupported === "function"
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : null);

  if (!checker) return null;

  const list = requireAudio
    ? PREFERRED_VIDEO_AUDIO_MIMES.filter((c) => c.supportsAudio)
    : PREFERRED_VIDEO_AUDIO_MIMES;

  for (const candidate of list) {
    try {
      if (checker(candidate.mimeType)) {
        return candidate;
      }
    } catch {
      // skip unsupported probe
    }
  }
  return null;
}

// ---------- Curve & Interpolation Helpers (time-based, fps-independent) ----------

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function progress(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0;
  return clamp01((t - start) / (end - start));
}

function easeOutCubic(x: number): number {
  const p = clamp01(x);
  return 1 - Math.pow(1 - p, 3);
}

function easeInOutCubic(x: number): number {
  const p = clamp01(x);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

function easeOutBack(x: number, overshoot = 1.45): number {
  const p = clamp01(x);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + overshoot * Math.pow(p - 1, 2);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ---------- Low-level Vector Drawing Primitives ----------

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/** Menggambar foto dengan aspect-fill (object-cover) agar tidak pernah gepeng. */
function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom = 1
) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.max(w / iw, h / ih) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

/** Menggambar bentuk stempel pos bergerigi (scalloped postage stamp) ala digital-scrapbook-3d-motion. */
function drawScallopedStampCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    fill: string;
    border: string;
    innerFill: string;
    zoneCode: string;
    zoneName: string;
    subtitle: string;
    collected: boolean;
    accent: string;
  }
) {
  ctx.save();
  ctx.shadowColor = "rgba(23, 53, 43, 0.22)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 8;

  ctx.fillStyle = opts.fill;
  roundedRectPath(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.shadowColor = "transparent";

  ctx.fillStyle = opts.border;
  const step = 22;
  const notchR = 5.2;
  for (let px = x + 16; px <= x + w - 16; px += step) {
    ctx.beginPath();
    ctx.arc(px, y, notchR, 0, Math.PI * 2);
    ctx.arc(px, y + h, notchR, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let py = y + 16; py <= y + h - 16; py += step) {
    ctx.beginPath();
    ctx.arc(x, py, notchR, 0, Math.PI * 2);
    ctx.arc(x + w, py, notchR, 0, Math.PI * 2);
    ctx.fill();
  }

  const pad = 14;
  ctx.fillStyle = opts.innerFill;
  roundedRectPath(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 10);
  ctx.fill();
  ctx.strokeStyle = opts.collected ? opts.accent : "rgba(23, 53, 43, 0.25)";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = opts.collected ? opts.accent : "#7A8C84";
  roundedRectPath(ctx, x + pad + 14, y + pad + 14, 132, 34, 17);
  ctx.fill();
  ctx.fillStyle = "#FFFDF7";
  ctx.font = "800 18px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(opts.zoneCode, x + pad + 14 + 66, y + pad + 31);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = opts.collected ? "#17352B" : "#5D7067";
  ctx.font = "800 25px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.fillText(truncateText(opts.zoneName, 22), x + pad + 16, y + pad + 88);

  ctx.fillStyle = opts.collected ? "#3F594E" : "#80918A";
  ctx.font = "600 19px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.fillText(truncateText(opts.subtitle, 28), x + pad + 16, y + pad + 118);

  if (opts.collected) {
    ctx.save();
    ctx.translate(x + w - 68, y + h - 54);
    ctx.rotate(-0.22);
    ctx.strokeStyle = opts.accent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = opts.accent;
    ctx.font = "900 11px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SUNMOR", 0, -6);
    ctx.font = "800 10px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.fillText("VALID ✓", 0, 10);
    ctx.restore();
  }

  ctx.restore();
}

/** Menggambar kartu Polaroid jajanan dengan bayangan kontak & isolasi masking tape. */
function drawPolaroidCard(
  ctx: CanvasRenderingContext2D,
  opts: {
    cx: number;
    cy: number;
    w: number;
    h: number;
    angleRad: number;
    photo: ReelPhotoItem | null;
    placeholderTitle: string;
    placeholderSub: string;
    accent: string;
    zoom?: number;
    tape?: boolean;
    pinNumber?: number;
    frameBg?: string;
    captionColor?: string;
  }
) {
  ctx.save();
  ctx.translate(opts.cx, opts.cy);
  ctx.rotate(opts.angleRad);

  const x = -opts.w / 2;
  const y = -opts.h / 2;

  ctx.shadowColor = "rgba(23, 53, 43, 0.28)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 16;

  ctx.fillStyle = opts.frameBg ?? "#FFFDF7";
  roundedRectPath(ctx, x, y, opts.w, opts.h, 24);
  ctx.fill();
  ctx.shadowColor = "transparent";

  ctx.strokeStyle = "#17352B";
  ctx.lineWidth = 4;
  ctx.stroke();

  const pad = 22;
  const photoW = opts.w - pad * 2;
  const photoH = opts.h - pad - 102;

  ctx.save();
  roundedRectPath(ctx, x + pad, y + pad, photoW, photoH, 14);
  ctx.clip();

  if (opts.photo) {
    drawCoverImage(
      ctx,
      opts.photo.image,
      x + pad,
      y + pad,
      photoW,
      photoH,
      opts.zoom ?? 1.03
    );
    const vg = ctx.createLinearGradient(0, y + pad, 0, y + pad + photoH);
    vg.addColorStop(0, "rgba(0,0,0,0.03)");
    vg.addColorStop(0.75, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(23,53,43,0.18)");
    ctx.fillStyle = vg;
    ctx.fillRect(x + pad, y + pad, photoW, photoH);
  } else {
    const bg = ctx.createLinearGradient(x, y, x + photoW, y + photoH);
    bg.addColorStop(0, "#17624A");
    bg.addColorStop(1, "#17352B");
    ctx.fillStyle = bg;
    ctx.fillRect(x + pad, y + pad, photoW, photoH);

    ctx.strokeStyle = "rgba(242, 168, 29, 0.14)";
    ctx.lineWidth = 18;
    for (let s = -photoH; s < photoW + photoH; s += 54) {
      ctx.beginPath();
      ctx.moveTo(x + pad + s, y + pad);
      ctx.lineTo(x + pad + s - photoH, y + pad + photoH);
      ctx.stroke();
    }

    drawTitikLapakPin(ctx, 0, y + pad + photoH / 2 - 26, 58);

    ctx.fillStyle = "#FFFDF7";
    ctx.font = "800 30px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      truncateText(opts.placeholderTitle, 20),
      0,
      y + pad + photoH / 2 + 66
    );
    ctx.fillStyle = "#F2A81D";
    ctx.font = "700 21px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.fillText(
      truncateText(opts.placeholderSub, 26),
      0,
      y + pad + photoH / 2 + 102
    );
  }
  ctx.restore();

  const capY = y + pad + photoH + 40;
  ctx.textAlign = "left";
  ctx.fillStyle = opts.captionColor ?? "#17352B";
  ctx.font = "800 28px 'Plus Jakarta Sans', Poppins, sans-serif";
  const capText = opts.photo?.caption || opts.placeholderTitle;
  ctx.fillText(truncateText(capText, 24), x + pad + 4, capY);

  ctx.fillStyle = opts.accent;
  ctx.font = "700 20px 'Plus Jakarta Sans', Poppins, sans-serif";
  const subText = opts.photo?.boothLabel || opts.placeholderSub;
  ctx.fillText(truncateText(subText, 30), x + pad + 4, capY + 32);

  if (opts.tape) {
    ctx.save();
    ctx.translate(0, y - 4);
    ctx.rotate(-0.04);
    ctx.fillStyle = "rgba(247, 207, 70, 0.72)";
    ctx.fillRect(-74, -18, 148, 36);
    ctx.strokeStyle = "rgba(23, 53, 43, 0.15)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-74, -18, 148, 36);
    ctx.restore();
  }

  if (opts.pinNumber !== undefined) {
    ctx.save();
    ctx.translate(x + opts.w - 28, y + 26);
    ctx.fillStyle = opts.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFFDF7";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#FFFDF7";
    ctx.font = "900 24px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`#${opts.pinNumber}`, 0, 1);
    ctx.restore();
  }

  ctx.restore();
}

/** Menggambar emblem pin + tenda merah-krem TitikLapak secara vektor tajam. */
function drawTitikLapakPin(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  const r = size * 0.56;

  ctx.beginPath();
  ctx.arc(0, -size * 0.12, r, Math.PI * 0.82, Math.PI * 2.18, false);
  ctx.quadraticCurveTo(r * 0.75, size * 0.42, 0, size * 0.78);
  ctx.quadraticCurveTo(-r * 0.75, size * 0.42, -r * 0.84, size * 0.18);
  ctx.closePath();
  ctx.fillStyle = "#17624A";
  ctx.fill();
  ctx.strokeStyle = "#17352B";
  ctx.lineWidth = Math.max(3, size * 0.06);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -size * 0.12, r * 0.72, 0, Math.PI * 2);
  ctx.fillStyle = "#FBF3DF";
  ctx.fill();

  const cw = r * 0.96;
  const ch = r * 0.42;
  const cx0 = -cw / 2;
  const cy0 = -size * 0.12 - ch * 0.6;
  const stripeCount = 5;
  const sw = cw / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#C7432B" : "#FFFDF7";
    ctx.fillRect(cx0 + i * sw, cy0, sw + 0.5, ch);
  }
  ctx.strokeStyle = "#17352B";
  ctx.lineWidth = Math.max(2, size * 0.035);
  ctx.strokeRect(cx0, cy0, cw, ch);

  ctx.fillStyle = "#F2A81D";
  ctx.fillRect(cx0 + cw * 0.12, cy0 + ch + 3, cw * 0.76, ch * 0.55);
  ctx.strokeRect(cx0 + cw * 0.12, cy0 + ch + 3, cw * 0.76, ch * 0.55);

  ctx.restore();
}

/** Menggambar bintang kilau 4-titik ala pink-mograph-typography-motion. */
function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = radius * 0.24;
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : inner;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

// ---------- Background Themes ----------

function drawTemplateBackground(
  ctx: CanvasRenderingContext2D,
  templateId: ReelTemplateId,
  t: number
) {
  const pulse = beatPulse(t, 2); // aksen lembut tiap 2 beat

  if (templateId === "scrapbook-3d") {
    ctx.fillStyle = "#FAF5E6";
    ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);

    const grad = ctx.createRadialGradient(540, 620, 80, 540, 960, 1200);
    grad.addColorStop(0, "rgba(255, 253, 247, 0.7)");
    grad.addColorStop(1, "rgba(235, 218, 184, 0.42)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);

    ctx.strokeStyle = "rgba(23, 53, 43, 0.07)";
    ctx.lineWidth = 2;
    const step = 48;
    for (let x = 0; x <= REEL_WIDTH; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, REEL_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= REEL_HEIGHT; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(REEL_WIDTH, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(199, 67, 43, 0.22)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(84, 0);
    ctx.lineTo(84, REEL_HEIGHT);
    ctx.stroke();
    return;
  }

  if (templateId === "emerald-photobooth") {
    const grad = ctx.createLinearGradient(0, 0, REEL_WIDTH, REEL_HEIGHT);
    grad.addColorStop(0, "#102B22");
    grad.addColorStop(0.5, "#163B2F");
    grad.addColorStop(1, "#0F261E");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);

    ctx.strokeStyle = "rgba(251, 243, 223, 0.07)";
    ctx.lineWidth = 1.5;
    for (let x = 36; x < REEL_WIDTH; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, REEL_HEIGHT);
      ctx.stroke();
    }
    for (let y = 36; y < REEL_HEIGHT; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(REEL_WIDTH, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(242, 168, 29, 0.14)";
    ctx.lineWidth = 2;
    for (let x = 180; x < REEL_WIDTH; x += 180) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, REEL_HEIGHT);
      ctx.stroke();
    }
    for (let y = 180; y < REEL_HEIGHT; y += 180) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(REEL_WIDTH, y);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(251, 243, 223, 0.28)";
    ctx.font = "700 16px 'Plus Jakarta Sans', monospace";
    ctx.textAlign = "left";
    for (let i = 1; i <= 9; i++) {
      const y = i * 180;
      ctx.fillRect(16, y, 22, 2);
      ctx.fillText(`0${i}`, 44, y + 6);
      ctx.fillRect(REEL_WIDTH - 38, y, 22, 2);
    }

    // Viewfinder corner brackets pulsing gently on every 2-beat accent
    ctx.strokeStyle = `rgba(242, 168, 29, ${(0.48 + pulse * 0.35).toFixed(2)})`;
    ctx.lineWidth = 5;
    const m = 48;
    const b = 46;
    const corners = [
      [m, m, 1, 1],
      [REEL_WIDTH - m, m, -1, 1],
      [m, REEL_HEIGHT - m, 1, -1],
      [REEL_WIDTH - m, REEL_HEIGHT - m, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * b, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * b);
      ctx.stroke();
    }
    return;
  }

  // `sunmor-mograph` — Warm Morning Liquid Glass Gradient
  const grad = ctx.createLinearGradient(0, 0, REEL_WIDTH, REEL_HEIGHT);
  grad.addColorStop(0, "#FFF7EA");
  grad.addColorStop(0.45, "#FDE8CC");
  grad.addColorStop(1, "#E1F2E8");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);

  const orb1X = 220 + Math.sin(t * 0.9) * 55;
  const orb1Y = 380 + Math.cos(t * 0.7) * 40;
  const g1 = ctx.createRadialGradient(orb1X, orb1Y, 10, orb1X, orb1Y, 360);
  g1.addColorStop(0, "rgba(242, 168, 29, 0.32)");
  g1.addColorStop(1, "rgba(242, 168, 29, 0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);

  const orb2X = 860 + Math.cos(t * 0.8) * 60;
  const orb2Y = 1480 + Math.sin(t * 0.6) * 50;
  const g2 = ctx.createRadialGradient(orb2X, orb2Y, 10, orb2X, orb2Y, 420);
  g2.addColorStop(0, "rgba(23, 98, 74, 0.24)");
  g2.addColorStop(1, "rgba(23, 98, 74, 0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);

  // Diagonal specular sheen sweeping once every 2 bars (3.886s)
  ctx.save();
  ctx.translate(REEL_WIDTH * 0.5, REEL_HEIGHT * 0.5);
  ctx.rotate(-0.42);
  const sheenPhase = ((t - REEL_BEAT_OFFSET + REEL_BAR_SEC * 2) % (REEL_BAR_SEC * 2)) / (REEL_BAR_SEC * 2);
  const sheenOffset = lerp(-900, 900, sheenPhase);
  const sheen = ctx.createLinearGradient(sheenOffset - 160, 0, sheenOffset + 160, 0);
  sheen.addColorStop(0, "rgba(255,255,255,0)");
  sheen.addColorStop(0.5, "rgba(255,255,255,0.3)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(-1200, -1400, 2400, 2800);
  ctx.restore();

  // Twinkling 4-point sparkle stars synced to the 123.5 BPM beat!
  const stars = [
    [160, 260, 22, "#F2A81D", 0],
    [930, 340, 26, "#C7432B", 1],
    [140, 1580, 20, "#17624A", 2],
    [920, 1420, 24, "#F2A81D", 3],
  ] as const;
  for (const [sx, sy, sr, col, offsetBeat] of stars) {
    const p = beatPulse(t - offsetBeat * REEL_BEAT_SEC * 0.5, 2);
    drawSparkleStar(ctx, sx, sy, sr * (0.8 + 0.35 * p), col, 0.4 + 0.6 * p);
  }
}

// ---------- Beat-Synced 12-Second Motion Reel Frame Renderer (123.5 BPM) ----------

/**
 * Merender 1 frame video reel pada waktu `t` detik (`0 <= t <= REEL_DURATION_SECONDS`).
 * Seluruh pergantian scene, kemunculan kartu polaroid, dan stempel terkunci pada beat 123.5 BPM.
 */
export function renderReelFrame(
  ctx: CanvasRenderingContext2D,
  payload: ReelRenderPayload,
  tRaw: number
) {
  const t = Math.max(0, Math.min(REEL_DURATION_SECONDS, tRaw));
  const { templateId, lang, badgeTitle, explorerName, collectedCount, totalZones } =
    payload;
  const isDark = templateId === "emerald-photobooth";
  const ink = isDark ? "#FFFDF7" : "#17352B";
  const subInk = isDark ? "#B7D3C7" : "#446256";
  const accent =
    templateId === "emerald-photobooth"
      ? "#F2A81D"
      : templateId === "sunmor-mograph"
      ? "#17624A"
      : "#C7432B";

  const downbeatPulse = beatPulse(t, 4);
  const halfBarPulse = beatPulse(t, 2);

  ctx.save();
  drawTemplateBackground(ctx, templateId, t);

  // Persistent minimal top metadata pill
  ctx.save();
  ctx.fillStyle = isDark ? "rgba(255,253,247,0.12)" : "rgba(255,253,247,0.84)";
  ctx.strokeStyle = isDark ? "rgba(242,168,29,0.5)" : "rgba(23,53,43,0.18)";
  ctx.lineWidth = 2;
  roundedRectPath(ctx, 210, 74, 660, 56, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = "800 21px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    `TITIKLAPAK · ${payload.locationLabel.toUpperCase()} · ${payload.dateLabel}`,
    540,
    102
  );
  ctx.restore();

  // ---------------- ACT 1 (Bar 1: 0.02s -> 1.96s): Beat-Synced Opener ----------------
  if (t < B2 + 0.22) {
    const enter = easeOutCubic(progress(t, B1, beatTime(1)));
    const exit = easeInOutCubic(progress(t, B2 - 0.16, B2 + 0.16));
    const camScale = lerp(1.15, 1.0, enter) * lerp(1.0, 0.92, exit);
    const alpha = 1 - exit;

    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.translate(540, 960);
    ctx.scale(camScale, camScale);
    ctx.translate(-540, -960);

    // Beat 1 (0.02s): Pin emblem pop-in
    const pinScale = easeOutBack(progress(t, B1, beatTime(1)), 1.35);
    ctx.save();
    ctx.translate(540, 510);
    ctx.scale(pinScale * (1 + downbeatPulse * 0.04), pinScale * (1 + downbeatPulse * 0.04));
    drawTitikLapakPin(ctx, 0, 0, 122);
    ctx.restore();

    // Beat 1.5: Eyebrow
    const eyeP = easeOutCubic(progress(t, beatTime(0.4), beatTime(1.1)));
    ctx.globalAlpha = clamp01(alpha * eyeP);
    ctx.fillStyle = accent;
    ctx.font = "800 30px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      lang === "en" ? "PASAR QUEST · SUNMOR JOGJA" : "PASAR QUEST · SUNMOR JOGJA",
      540,
      675 + (1 - eyeP) * 20
    );

    // Beat 2 (0.51s): Stabilo Yellow Highlighter Wipe + Badge Title Slam
    const wipe = easeOutCubic(progress(t, beatTime(1), beatTime(1.85)));
    ctx.save();
    const hlW = 800 * wipe;
    ctx.fillStyle = isDark ? "rgba(242, 168, 29, 0.94)" : "#F7CF46";
    roundedRectPath(ctx, 140, 730, Math.max(0, hlW), 114, 22);
    ctx.fill();
    ctx.restore();

    const titleP = easeOutBack(progress(t, beatTime(1), beatTime(1.8)), 1.25);
    ctx.save();
    ctx.globalAlpha = clamp01(alpha * progress(t, beatTime(0.95), beatTime(1.3)));
    ctx.translate(540, 787);
    ctx.scale(lerp(0.8, 1, titleP), lerp(0.8, 1, titleP));
    ctx.fillStyle = isDark ? "#133026" : "#17352B";
    ctx.font = "900 70px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeTitle, 0, 0);
    ctx.restore();

    // Beat 3 (0.99s): Explorer Name
    const nameP = easeOutCubic(progress(t, beatTime(2), beatTime(2.7)));
    ctx.globalAlpha = clamp01(alpha * nameP);
    ctx.fillStyle = ink;
    ctx.font = "700 36px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(
      `${lang === "en" ? "Explorer" : "Penjelajah"}: ${truncateText(explorerName, 24)}`,
      540,
      935 + (1 - nameP) * 24
    );

    // Beat 4 (1.48s): Stats Card pops right before Bar 2 transition!
    const cardP = easeOutBack(progress(t, beatTime(3), beatTime(3.8)), 1.2);
    ctx.save();
    ctx.globalAlpha = clamp01(alpha * progress(t, beatTime(2.95), beatTime(3.3)));
    ctx.translate(540, 1130);
    ctx.scale(cardP, cardP);
    ctx.fillStyle = isDark ? "rgba(255, 253, 247, 0.1)" : "#FFFDF7";
    roundedRectPath(ctx, -330, -96, 660, 192, 34);
    ctx.fill();
    ctx.strokeStyle = isDark ? "#F2A81D" : "#17352B";
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = isDark ? "#F2A81D" : "#C7432B";
    ctx.font = "900 76px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${collectedCount} / ${totalZones}`, 0, -18);

    ctx.fillStyle = ink;
    ctx.font = "800 26px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.fillText(
      lang === "en" ? "MISSION STAMPS COLLECTED" : "STEMPEL MISI TERKUMPUL",
      0,
      46
    );
    ctx.restore();

    if (payload.photos.length > 0) {
      const pPill = easeOutCubic(progress(t, beatTime(3.1), beatTime(3.75)));
      ctx.save();
      ctx.globalAlpha = clamp01(alpha * pPill);
      ctx.fillStyle = "#17624A";
      roundedRectPath(ctx, 270, 1292, 540, 62, 31);
      ctx.fill();
      ctx.fillStyle = "#FFFDF7";
      ctx.font = "800 24px 'Plus Jakarta Sans', Poppins, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        lang === "en"
          ? `+ ${payload.photos.length} SUNMOR SNACK MOMENTS`
          : `+ ${payload.photos.length} MOMEN JAJANAN SUNMOR`,
        540,
        1323
      );
      ctx.restore();
    }

    ctx.restore();
  }

  // ---------------- ACT 2 (Bars 2–4: 1.96s -> 7.79s): Beat-Synced Jajanan Showcase ----------------
  if (t >= B2 - 0.12 && t < B5 + 0.2) {
    const enter = easeOutCubic(progress(t, B2 - 0.08, B2 + 0.34));
    const exit = easeInOutCubic(progress(t, B5 - 0.22, B5 + 0.12));
    const alpha = enter * (1 - exit);

    ctx.save();
    ctx.globalAlpha = clamp01(alpha);

    // Subtle bar-synced headline lift
    const headerBounce = 1 + halfBarPulse * 0.015;
    ctx.save();
    ctx.translate(540, 260);
    ctx.scale(headerBounce, headerBounce);
    ctx.fillStyle = accent;
    ctx.font = "800 26px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      lang === "en" ? "TODAY'S SUNMOR HAUL" : "JAJANAN SUNMOR HARI INI",
      0,
      -28 + (1 - enter) * 24
    );
    ctx.fillStyle = ink;
    ctx.font = "900 54px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.fillText(
      payload.photos.length > 0
        ? lang === "en"
          ? "Taste & Trail Highlights"
          : "Jejak Kuliner & Momen"
        : lang === "en"
        ? "Sunmor Corridor Highlights"
        : "Sorotan Jelajah Sunmor",
      0,
      40 + (1 - enter) * 24
    );
    ctx.restore();

    const photos = payload.photos;
    const collectedStamps = payload.stamps.filter((s) => s.collected);

    if (templateId === "emerald-photobooth") {
      // Photobooth Filmstrip stepping cleanly on Bars 2, 3, and 4!
      const stripW = 780;
      const stripX = (REEL_WIDTH - stripW) / 2;
      const itemCount = Math.max(2, photos.length);
      const frameH = 560;
      const gap = 36;
      const totalStripH = itemCount * (frameH + gap) + 90;
      const maxScroll = Math.max(0, totalStripH - 1220);

      // Stepped musical glide: Bar 2 -> Bar 3 -> Bar 4
      const seg1 = easeInOutCubic(progress(t, B2 + 0.4, B3)) * 0.48;
      const seg2 = easeInOutCubic(progress(t, B3 + 0.4, B4)) * 0.37;
      const seg3 = easeInOutCubic(progress(t, B4 + 0.3, B5 - 0.3)) * 0.15;
      const scrollNorm = clamp01(seg1 + seg2 + seg3);
      const stripY = 360 - scrollNorm * maxScroll;

      ctx.save();
      roundedRectPath(ctx, stripX - 20, 350, stripW + 40, 1280, 34);
      ctx.clip();

      ctx.fillStyle = "#FFFDF7";
      roundedRectPath(ctx, stripX, stripY, stripW, totalStripH, 26);
      ctx.fill();
      ctx.strokeStyle = "#F2A81D";
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = "#133026";
      for (let sy = stripY + 28; sy < stripY + totalStripH - 20; sy += 52) {
        roundedRectPath(ctx, stripX + 16, sy, 22, 30, 6);
        ctx.fill();
        roundedRectPath(ctx, stripX + stripW - 38, sy, 22, 30, 6);
        ctx.fill();
      }

      for (let i = 0; i < itemCount; i++) {
        const fy = stripY + 42 + i * (frameH + gap);
        const fx = stripX + 58;
        const fw = stripW - 116;
        const fh = frameH - 64;
        const photo = photos[i] ?? null;
        const stampFallback = collectedStamps[i] ?? payload.stamps[i];

        ctx.save();
        roundedRectPath(ctx, fx, fy, fw, fh, 18);
        ctx.clip();
        if (photo) {
          drawCoverImage(
            ctx,
            photo.image,
            fx,
            fy,
            fw,
            fh,
            1.03 + scrollNorm * 0.05 + halfBarPulse * 0.015
          );
        } else {
          ctx.fillStyle = "#17624A";
          ctx.fillRect(fx, fy, fw, fh);
          drawTitikLapakPin(ctx, fx + fw / 2, fy + fh / 2 - 20, 68);
        }
        ctx.restore();

        ctx.fillStyle = "#17352B";
        ctx.font = "800 26px 'Plus Jakarta Sans', Poppins, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(
          truncateText(
            photo?.caption ||
              stampFallback?.standName ||
              stampFallback?.zoneName ||
              `Stop #${i + 1}`,
            26
          ),
          fx + 4,
          fy + fh + 42
        );
        ctx.fillStyle = "#C7432B";
        ctx.font = "800 20px 'Plus Jakarta Sans', monospace";
        ctx.textAlign = "right";
        ctx.fillText(`FRAME 0${i + 1}`, fx + fw - 4, fy + fh + 42);
      }

      ctx.restore();
    } else if (templateId === "sunmor-mograph") {
      // 3-Card Fanned Triptych — switches active photo EXACTLY on beat boundaries!
      const fanP = easeOutBack(progress(t, B2, beatTime(6)), 1.15);
      const photoCount = Math.max(1, photos.length);
      // 3 bars = 12 beats -> divide cleanly across photos (e.g. 3 beats each for 4 photos, 4 beats for 3 photos)
      const beatsSinceB2 = Math.max(0, (t - B2) / REEL_BEAT_SEC);
      const beatsPerPhoto = 12 / photoCount;
      const activeIdx = Math.min(
        photoCount - 1,
        Math.floor(beatsSinceB2 / beatsPerPhoto)
      );
      const localBeatFrac = (beatsSinceB2 % beatsPerPhoto) / beatsPerPhoto;
      const swapPop = easeOutBack(progress(localBeatFrac, 0, 0.22), 1.1);

      const slots = [
        {
          idx: (activeIdx + 1) % photoCount,
          dx: -255 * fanP,
          dy: 95,
          rot: -0.14 * fanP,
          scale: 0.77,
        },
        {
          idx: (activeIdx + 2) % photoCount,
          dx: 255 * fanP,
          dy: 112,
          rot: 0.14 * fanP,
          scale: 0.77,
        },
        {
          idx: activeIdx,
          dx: 0,
          dy: 0,
          rot: Math.sin(t * 1.3) * 0.014,
          scale: lerp(0.93, 1.0, swapPop) * (1 + halfBarPulse * 0.016),
        },
      ];

      for (const slot of slots) {
        const photo = photos[slot.idx] ?? null;
        const fallback = collectedStamps[slot.idx] ?? payload.stamps[slot.idx];
        ctx.save();
        ctx.translate(540 + slot.dx, 940 + slot.dy);
        ctx.scale(slot.scale, slot.scale);
        drawPolaroidCard(ctx, {
          cx: 0,
          cy: 0,
          w: 640,
          h: 820,
          angleRad: slot.rot,
          photo,
          placeholderTitle:
            fallback?.standName || fallback?.zoneName || "Sunmor Jogja",
          placeholderSub:
            fallback?.standCode || fallback?.zoneCode || "TitikLapak",
          accent: "#17624A",
          zoom: 1.03 + localBeatFrac * 0.05,
          frameBg: "rgba(255, 253, 247, 0.94)",
        });
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = "rgba(255, 253, 247, 0.86)";
      ctx.strokeStyle = "rgba(23, 53, 43, 0.25)";
      ctx.lineWidth = 3;
      roundedRectPath(ctx, 150, 1470, 780, 108, 32);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#17352B";
      ctx.font = "800 30px 'Plus Jakarta Sans', Poppins, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const activeCaption =
        photos[activeIdx]?.caption ||
        (lang === "en" ? "Sunday Morning Market Trail" : "Serunya Jajan Minggu Pagi");
      ctx.fillText(truncateText(activeCaption, 32), 540, 1524);
      ctx.restore();
    } else {
      // `scrapbook-3d` — Polaroids drop sequentially EXACTLY on the 123.5 BPM beats!
      const displayCount = Math.min(4, Math.max(1, photos.length || 2));
      const layouts: Record<
        number,
        Array<{
          cx: number;
          cy: number;
          w: number;
          h: number;
          rot: number;
          beatDrop: number;
        }>
      > = {
        1: [{ cx: 540, cy: 960, w: 720, h: 900, rot: -0.025, beatDrop: 4 }],
        2: [
          { cx: 365, cy: 730, w: 510, h: 620, rot: -0.075, beatDrop: 4 },
          { cx: 710, cy: 1230, w: 510, h: 620, rot: 0.065, beatDrop: 8 },
        ],
        3: [
          { cx: 340, cy: 650, w: 460, h: 540, rot: -0.07, beatDrop: 4 },
          { cx: 755, cy: 940, w: 450, h: 530, rot: 0.07, beatDrop: 6 },
          { cx: 390, cy: 1320, w: 470, h: 540, rot: -0.04, beatDrop: 8 },
        ],
        4: [
          { cx: 325, cy: 660, w: 440, h: 510, rot: -0.06, beatDrop: 4 },
          { cx: 760, cy: 710, w: 440, h: 510, rot: 0.055, beatDrop: 6 },
          { cx: 335, cy: 1245, w: 440, h: 510, rot: 0.045, beatDrop: 8 },
          { cx: 755, cy: 1295, w: 440, h: 510, rot: -0.05, beatDrop: 10 },
        ],
      };

      const cards = layouts[displayCount] ?? layouts[2];

      // Gentle Bar-4 tabletop zoom-in after all polaroids have landed
      const bar4Zoom = lerp(1.0, 1.045, easeInOutCubic(progress(t, B4, B5 - 0.2)));
      ctx.save();
      ctx.translate(540, 980);
      ctx.scale(bar4Zoom, bar4Zoom);
      ctx.translate(-540, -980);

      if (cards.length >= 2) {
        const lineP = easeOutCubic(progress(t, beatTime(5), beatTime(11)));
        ctx.save();
        ctx.globalAlpha = clamp01(alpha * lineP);
        ctx.strokeStyle = "#C7432B";
        ctx.lineWidth = 5;
        ctx.setLineDash([14, 12]);
        ctx.beginPath();
        cards.forEach((c, idx) => {
          if (idx === 0) ctx.moveTo(c.cx, c.cy);
          else ctx.lineTo(c.cx, c.cy);
        });
        ctx.stroke();
        ctx.restore();
      }

      cards.forEach((card, idx) => {
        const dropStart = beatTime(card.beatDrop);
        const pop = easeOutBack(progress(t, dropStart, dropStart + REEL_BEAT_SEC * 1.1), 1.2);
        if (t < dropStart - 0.05) return;
        const photo = photos[idx] ?? null;
        const stampFallback = collectedStamps[idx] ?? payload.stamps[idx];

        ctx.save();
        ctx.translate(card.cx, card.cy + (1 - pop) * 76);
        ctx.scale(pop, pop);
        drawPolaroidCard(ctx, {
          cx: 0,
          cy: 0,
          w: card.w,
          h: card.h,
          angleRad: card.rot,
          photo,
          placeholderTitle:
            stampFallback?.standName ||
            stampFallback?.zoneName ||
            `Sunmor #${idx + 1}`,
          placeholderSub:
            stampFallback?.standCode || stampFallback?.zoneCode || "TitikLapak",
          accent: "#C7432B",
          tape: true,
          pinNumber: idx + 1,
          zoom: 1.04 + halfBarPulse * 0.012,
        });
        ctx.restore();
      });

      ctx.restore();
    }

    ctx.restore();
  }

  // ---------------- ACT 3 (Bar 5: 7.79s -> 9.74s): 1 Stamp Per Beat! ----------------
  if (t >= B5 - 0.1 && t < B6 + 0.18) {
    const enter = easeOutCubic(progress(t, B5 - 0.05, B5 + 0.3));
    const exit = easeInOutCubic(progress(t, B6 - 0.2, B6 + 0.14));
    const alpha = enter * (1 - exit);

    ctx.save();
    ctx.globalAlpha = clamp01(alpha);

    ctx.fillStyle = accent;
    ctx.font = "800 26px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      lang === "en" ? "STAMP PASSPORT" : "PASPOR STEMPEL",
      540,
      235
    );
    ctx.fillStyle = ink;
    ctx.font = "900 54px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.fillText(
      `${collectedCount} / ${totalZones} ${lang === "en" ? "Mission Stamps" : "Stempel Misi"}`,
      540,
      305
    );

    const orderedStamps = [...payload.stamps]
      .sort((a, b) => Number(b.collected) - Number(a.collected))
      .slice(0, 6);

    const colW = 456;
    const rowH = 195;
    const startX = 72;
    const startY = 390;
    const gapX = 24;
    const gapY = 30;

    orderedStamps.forEach((st, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = startX + col * (colW + gapX);
      const sy = startY + row * (rowH + gapY);
      // 1 stamp slams cleanly per beat across Bar 5 (beats 16, 17, 18, 19)
      const slamStart = beatTime(16 + Math.min(idx, 3) * 0.72);
      const stampP = easeOutBack(
        progress(t, slamStart, slamStart + REEL_BEAT_SEC * 0.75),
        1.35
      );
      if (t < slamStart - 0.04) return;

      ctx.save();
      ctx.translate(sx + colW / 2, sy + rowH / 2);
      ctx.scale(lerp(1.28, 1, stampP), lerp(1.28, 1, stampP));
      ctx.globalAlpha = clamp01(
        alpha * progress(t, slamStart, slamStart + 0.16)
      );

      drawScallopedStampCard(ctx, -colW / 2, -rowH / 2, colW, rowH, {
        fill: isDark ? "#FBF3DF" : "#FFFDF7",
        border: isDark ? "#133026" : "#FAF5E6",
        innerFill: st.collected ? "#FFFDF7" : "#F3EBDA",
        zoneCode: st.zoneCode,
        zoneName: st.zoneName.split("–")[0].trim(),
        subtitle: st.collected
          ? `${st.standCode ?? ""} · ${st.standName ?? "Check-in"}`
          : lang === "en"
          ? "Not visited yet"
          : "Belum dikunjungi",
        collected: st.collected,
        accent: st.collected ? "#17624A" : "#7A8C84",
      });
      ctx.restore();
    });

    const barW = 900;
    const ratio = totalZones > 0 ? collectedCount / totalZones : 0;
    const barFill = barW * ratio * easeOutCubic(progress(t, beatTime(17), beatTime(19.5)));
    ctx.fillStyle = isDark ? "rgba(255,253,247,0.14)" : "#EADEC6";
    roundedRectPath(ctx, 90, 1110, barW, 38, 19);
    ctx.fill();
    ctx.strokeStyle = isDark ? "#F2A81D" : "#17352B";
    ctx.lineWidth = 4;
    ctx.stroke();

    if (barFill > 8) {
      ctx.fillStyle = isDark ? "#F2A81D" : "#17624A";
      roundedRectPath(ctx, 90, 1110, Math.max(36, barFill), 38, 19);
      ctx.fill();
    }

    if (payload.photos.length > 0) {
      const stripY = 1230;
      const thumbSize = 200;
      const count = Math.min(4, payload.photos.length);
      const totalW = count * thumbSize + (count - 1) * 24;
      const sx0 = (REEL_WIDTH - totalW) / 2;

      payload.photos.slice(0, 4).forEach((p, idx) => {
        const px = sx0 + idx * (thumbSize + 24);
        ctx.save();
        ctx.translate(px + thumbSize / 2, stripY + thumbSize / 2);
        ctx.rotate((idx % 2 === 0 ? -1 : 1) * 0.04);
        ctx.fillStyle = "#FFFDF7";
        roundedRectPath(ctx, -thumbSize / 2, -thumbSize / 2, thumbSize, thumbSize + 28, 16);
        ctx.fill();
        ctx.strokeStyle = "#17352B";
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.save();
        roundedRectPath(
          ctx,
          -thumbSize / 2 + 12,
          -thumbSize / 2 + 12,
          thumbSize - 24,
          thumbSize - 24,
          10
        );
        ctx.clip();
        drawCoverImage(
          ctx,
          p.image,
          -thumbSize / 2 + 12,
          -thumbSize / 2 + 12,
          thumbSize - 24,
          thumbSize - 24
        );
        ctx.restore();
        ctx.restore();
      });
    }

    ctx.restore();
  }

  // ---------------- ACT 4 (Bar 6: 9.74s -> 12.0s): Finale & Final Chord Sparkle ----------------
  if (t >= B6 - 0.08) {
    const enter = easeOutCubic(progress(t, B6 - 0.04, beatTime(21)));
    const pop = easeOutBack(progress(t, B6, beatTime(21.2)), 1.2);
    const ctaPop = easeOutBack(progress(t, beatTime(22), beatTime(23)), 1.18);
    const chordSpark = easeOutCubic(progress(t, B_END_CHORD - 0.04, B_END_CHORD + 0.25));

    ctx.save();
    ctx.globalAlpha = clamp01(enter);

    ctx.save();
    ctx.translate(540, 670);
    ctx.scale(pop, pop);
    drawTitikLapakPin(ctx, 0, 0, 152);
    ctx.restore();

    ctx.fillStyle = ink;
    ctx.font = "900 78px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TitikLapak", 540, 875);

    ctx.fillStyle = accent;
    ctx.font = "900 44px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.fillText(badgeTitle, 540, 955);

    ctx.fillStyle = subInk;
    ctx.font = "700 30px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.fillText(
      `${collectedCount}/${totalZones} ${lang === "en" ? "Stamps" : "Stempel"} · ${truncateText(explorerName, 24)}`,
      540,
      1025
    );

    // Beat 22 (10.71s): CTA pill pops in cleanly on the beat
    ctx.save();
    ctx.globalAlpha = clamp01(enter * progress(t, beatTime(21.9), beatTime(22.4)));
    ctx.translate(540, 1176);
    ctx.scale(ctaPop, ctaPop);
    ctx.fillStyle = isDark ? "#F2A81D" : "#C7432B";
    roundedRectPath(ctx, -330, -46, 660, 92, 46);
    ctx.fill();
    ctx.strokeStyle = "#17352B";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = isDark ? "#133026" : "#FFFDF7";
    ctx.font = "900 34px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(
      lang === "en" ? "Explore Sunmor Jogja" : "Jelajahi Sunmor Jogja",
      0,
      0
    );
    ctx.restore();

    ctx.fillStyle = ink;
    ctx.font = "800 36px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("titiklapak.com", 540, 1320);

    // Final button chord sparkle burst at 11.68s
    if (chordSpark > 0) {
      drawSparkleStar(ctx, 355, 585, 34 * chordSpark, "#F2A81D", chordSpark);
      drawSparkleStar(ctx, 730, 610, 28 * chordSpark, "#C7432B", chordSpark);
      drawSparkleStar(ctx, 765, 1110, 26 * chordSpark, "#17624A", chordSpark);
    }

    ctx.restore();
  }

  ctx.fillStyle = subInk;
  ctx.font = "700 22px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("titiklapak.com · Peta Digital UMKM Sunmor Jogja", 540, 1850);

  ctx.restore();
}

// ---------- Static All-In-One 1080×1920 Editorial Stamp + Snack Poster (PNG) ----------

export function renderEditorialPoster(
  ctx: CanvasRenderingContext2D,
  payload: ReelRenderPayload
) {
  const { templateId, lang, badgeTitle, explorerName, collectedCount, totalZones } =
    payload;
  const isDark = templateId === "emerald-photobooth";
  const ink = isDark ? "#FFFDF7" : "#17352B";
  const subInk = isDark ? "#B7D3C7" : "#446256";
  const accent =
    templateId === "emerald-photobooth"
      ? "#F2A81D"
      : templateId === "sunmor-mograph"
      ? "#17624A"
      : "#C7432B";

  ctx.save();
  drawTemplateBackground(ctx, templateId, 2.2);

  ctx.fillStyle = isDark ? "rgba(255,253,247,0.12)" : "#FFFDF7";
  ctx.strokeStyle = isDark ? "#F2A81D" : "#17352B";
  ctx.lineWidth = 4;
  roundedRectPath(ctx, 130, 78, 820, 68, 34);
  ctx.fill();
  ctx.stroke();

  drawTitikLapakPin(ctx, 180, 112, 34);
  ctx.fillStyle = ink;
  ctx.font = "800 24px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`TITIKLAPAK · PASAR QUEST · ${payload.dateLabel}`, 562, 112);

  ctx.fillStyle = isDark ? "#F2A81D" : "#F7CF46";
  roundedRectPath(ctx, 120, 188, 840, 108, 22);
  ctx.fill();

  ctx.fillStyle = "#17352B";
  ctx.font = "900 66px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeTitle, 540, 242);

  ctx.fillStyle = ink;
  ctx.font = "700 30px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(
    `${truncateText(explorerName, 24)} · ${collectedCount}/${totalZones} ${
      lang === "en" ? "Mission Booths" : "Stand Misi"
    } · ${payload.locationLabel}`,
    540,
    346
  );

  const hasPhotos = payload.photos.length > 0;
  let stampStartY = 400;

  if (hasPhotos) {
    const shown = payload.photos.slice(0, 3);
    const count = shown.length;
    const cardW = count === 1 ? 560 : count === 2 ? 430 : 306;
    const cardH = count === 1 ? 520 : count === 2 ? 470 : 390;
    const gap = count === 3 ? 22 : 34;
    const totalW = count * cardW + (count - 1) * gap;
    const x0 = (REEL_WIDTH - totalW) / 2;
    const cy = count === 1 ? 655 : 625;

    shown.forEach((photo, idx) => {
      const cx = x0 + idx * (cardW + gap) + cardW / 2;
      const rot =
        count === 1 ? -0.02 : idx === 0 ? -0.045 : idx === count - 1 ? 0.045 : 0.01;
      drawPolaroidCard(ctx, {
        cx,
        cy,
        w: cardW,
        h: cardH,
        angleRad: rot,
        photo,
        placeholderTitle: photo.caption,
        placeholderSub: photo.boothLabel || payload.locationLabel,
        accent,
        tape: templateId === "scrapbook-3d",
        pinNumber: idx + 1,
      });
    });

    stampStartY = count === 1 ? 970 : 910;
  } else {
    ctx.fillStyle = isDark ? "rgba(255,253,247,0.1)" : "#FFFDF7";
    ctx.strokeStyle = isDark ? "#F2A81D" : "#17352B";
    ctx.lineWidth = 5;
    roundedRectPath(ctx, 130, 390, 820, 170, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = "900 72px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      `${collectedCount} / ${totalZones} ${lang === "en" ? "BOOTHS" : "STAND"}`,
      540,
      478
    );

    ctx.fillStyle = subInk;
    ctx.font = "700 24px 'Plus Jakarta Sans', Poppins, sans-serif";
    ctx.fillText(
      lang === "en"
        ? `PASAR QUEST · ${payload.locationLabel.toUpperCase()}`
        : `PASAR QUEST · ${payload.locationLabel.toUpperCase()}`,
      540,
      528
    );

    stampStartY = 610;
  }

  const maxStamps = hasPhotos ? 4 : 6;
  const orderedStamps = [...payload.stamps]
    .sort((a, b) => Number(b.collected) - Number(a.collected))
    .slice(0, maxStamps);

  const colW = 456;
  const rowH = 188;
  const startX = 72;
  const gapX = 24;
  const gapY = 26;

  orderedStamps.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = startX + col * (colW + gapX);
    const sy = stampStartY + row * (rowH + gapY);

    drawScallopedStampCard(ctx, sx, sy, colW, rowH, {
      fill: isDark ? "#FBF3DF" : "#FFFDF7",
      border: isDark ? "#133026" : "#FAF5E6",
      innerFill: st.collected ? "#FFFDF7" : "#F3EBDA",
      zoneCode: st.zoneCode,
      zoneName: st.zoneName.split("–")[0].trim(),
      subtitle: st.collected
        ? `${st.standCode ?? ""} · ${st.standName ?? "Check-in"}`
        : lang === "en"
        ? "Not visited yet"
        : "Belum dikunjungi",
      collected: st.collected,
      accent: st.collected ? "#17624A" : "#7A8C84",
    });
  });

  const footerY = 1715;
  ctx.fillStyle = isDark ? "#F2A81D" : "#17352B";
  roundedRectPath(ctx, 130, footerY, 820, 108, 54);
  ctx.fill();

  ctx.fillStyle = isDark ? "#133026" : "#FFFDF7";
  ctx.font = "900 32px 'Plus Jakarta Sans', Poppins, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("titiklapak.com · Sunmor Jogja", 540, footerY + 54);

  ctx.restore();
}

// ---------- Real Sunmor BGM Audio Pipeline (Web Audio decodeAudioData) ----------

interface AudioTrackBundle {
  stream: MediaStream;
  startPlayback: () => void;
  cleanup: () => void;
}

async function createRealBgmAudioTrack(
  bgmUrl: string,
  durationSeconds: number
): Promise<AudioTrackBundle | null> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    const res = await fetch(bgmUrl, { cache: "force-cache" });
    if (!res.ok) return null;
    const arrBuf = await res.arrayBuffer();

    const audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }

    const audioBuffer = await audioCtx.decodeAudioData(arrBuf.slice(0));
    const dest = audioCtx.createMediaStreamDestination();
    const gain = audioCtx.createGain();
    gain.gain.value = 0.9;
    gain.connect(dest);

    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gain);

    return {
      stream: dest.stream,
      startPlayback: () => {
        const now = audioCtx.currentTime;
        gain.gain.setValueAtTime(0.9, now);
        gain.gain.setValueAtTime(0.9, now + Math.max(0, durationSeconds - 0.35));
        gain.gain.linearRampToValueAtTime(0.001, now + durationSeconds);
        source.start(now, 0, durationSeconds + 0.05);
      },
      cleanup: () => {
        try {
          source.stop();
        } catch {
          // ignore
        }
        audioCtx.close().catch(() => {});
      },
    };
  } catch {
    return null;
  }
}

// ---------- High-Resolution Video Reel Recorder (Client-Side, Beat-Locked) ----------

export interface RecordedVideoResult {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: "mp4" | "webm";
  fileName: string;
}

export async function recordQuestReelVideo(
  payload: ReelRenderPayload,
  options: {
    withMusic: boolean;
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  }
): Promise<RecordedVideoResult> {
  const preferredWithAudio = options.withMusic
    ? pickSupportedVideoMime(undefined, true)
    : null;
  const format = preferredWithAudio ?? pickSupportedVideoMime(undefined, false);
  if (!format) {
    throw new Error(
      payload.lang === "en"
        ? "Your browser does not support in-browser video recording. Use Download Poster PNG instead."
        : "Browser ini belum mendukung rekaman video langsung. Kamu tetap bisa mengunduh Poster Stempel PNG."
    );
  }

  const canvas = document.createElement("canvas");
  canvas.width = REEL_WIDTH;
  canvas.height = REEL_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia.");
  }

  renderReelFrame(ctx, payload, 0);

  const canvasStream = canvas.captureStream(REEL_FPS);
  const audioBundle =
    options.withMusic && format.supportsAudio
      ? await createRealBgmAudioTrack(REEL_BGM_URL, REEL_DURATION_SECONDS)
      : null;

  let recorder: MediaRecorder;
  try {
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...(audioBundle ? audioBundle.stream.getAudioTracks() : []),
    ]);
    recorder = new MediaRecorder(combinedStream, {
      mimeType: format.mimeType,
      videoBitsPerSecond: 5_200_000,
    });
  } catch {
    audioBundle?.cleanup();
    recorder = new MediaRecorder(canvasStream, {
      mimeType: format.mimeType,
      videoBitsPerSecond: 5_200_000,
    });
  }

  const chunks: Blob[] = [];

  return new Promise<RecordedVideoResult>((resolve, reject) => {
    let rafId = 0;
    let finished = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      canvasStream.getTracks().forEach((tr) => tr.stop());
      audioBundle?.cleanup();
    };

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error("Gagal merekam video reel."));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      cleanup();
      const blob = new Blob(chunks, { type: format.mimeType });
      const url = URL.createObjectURL(blob);
      const slug = payload.badgeTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const fileName = `titiklapak-reel-${payload.templateId}-${slug}.${format.extension}`;
      resolve({
        blob,
        url,
        mimeType: format.mimeType,
        extension: format.extension,
        fileName,
      });
    };

    if (options.signal) {
      options.signal.addEventListener("abort", () => {
        if (finished) return;
        finished = true;
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          // ignore
        }
        cleanup();
        reject(new Error("Pembuatan video dibatalkan."));
      });
    }

    // Mulai recorder & audio secara serentak agar frame & beat 123.5 BPM terkunci presisi!
    recorder.start(250);
    audioBundle?.startPlayback();
    const startMs = performance.now();

    const tick = (now: number) => {
      if (finished) return;
      const elapsedSec = (now - startMs) / 1000;
      const pct = Math.min(
        100,
        Math.round((elapsedSec / REEL_DURATION_SECONDS) * 100)
      );
      options.onProgress?.(pct);

      renderReelFrame(ctx, payload, Math.min(elapsedSec, REEL_DURATION_SECONDS));

      if (elapsedSec >= REEL_DURATION_SECONDS) {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

/** Membantu mengekspor poster statis PNG 1080×1920 dari template yang dipilih. */
export async function renderPosterToBlob(
  payload: ReelRenderPayload
): Promise<{ blob: Blob; url: string; fileName: string }> {
  const canvas = document.createElement("canvas");
  canvas.width = REEL_WIDTH;
  canvas.height = REEL_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia.");

  renderEditorialPoster(ctx, payload);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Gagal membuat file PNG."));
    }, "image/png");
  });

  const url = URL.createObjectURL(blob);
  const slug = payload.badgeTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    blob,
    url,
    fileName: `titiklapak-stempel-${payload.templateId}-${slug}.png`,
  };
}

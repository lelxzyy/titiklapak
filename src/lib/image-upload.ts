"use client";

import { MAX_DATA_IMAGE_URL_CHARS } from "./validators";

const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024; // 8 MB file mentah dari kamera HP
const TARGET_MAX_CHARS = Math.min(165_000, MAX_DATA_IMAGE_URL_CHARS - 20_000);
const MAX_EDGE_PX = 800;

export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Mengubah file gambar dari perangkat pedagang menjadi data URL WebP/JPEG terkompresi
 * yang aman dan ringan (~40–110 KB) agar lancar disimpan dan tampil cepat di Vercel & MongoDB.
 */
export async function compressUploadedImage(
  file: File,
  lang: "id" | "en" = "id"
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
    throw new Error(
      lang === "en"
        ? "Please choose a JPG, PNG, or WebP photo."
        : "Pilih file foto JPG, PNG, atau WebP."
    );
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error(
      lang === "en"
        ? "Photo size must be under 8 MB."
        : "Ukuran foto maksimal 8 MB."
    );
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            lang === "en"
              ? "Could not read the selected photo."
              : "Foto yang dipilih tidak bisa dibaca."
          )
        );
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error(
        lang === "en" ? "Invalid image dimensions." : "Ukuran gambar tidak valid."
      );
    }

    const scale = Math.min(1, MAX_EDGE_PX / Math.max(srcW, srcH));
    let width = Math.max(1, Math.round(srcW * scale));
    let height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error(
        lang === "en"
          ? "Browser cannot process images right now."
          : "Browser tidak dapat memproses gambar saat ini."
      );
    }

    const renderAt = (w: number, h: number) => {
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = "#FFFDF7";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
    };

    renderAt(width, height);

    // Uji dukungan WebP di browser, fallback ke JPEG bila tidak didukung
    const testWebp = canvas.toDataURL("image/webp", 0.8);
    const mime = testWebp.startsWith("data:image/webp;base64,")
      ? "image/webp"
      : "image/jpeg";

    const qualities = [0.84, 0.74, 0.64, 0.52, 0.4];
    let bestUrl = "";

    for (const q of qualities) {
      const candidate = canvas.toDataURL(mime, q);
      bestUrl = candidate;
      if (candidate.length <= TARGET_MAX_CHARS) {
        return { dataUrl: candidate, width, height };
      }
    }

    // Jika foto masih besar (mis. detail sangat tinggi), perkecil lagi 65%
    width = Math.max(1, Math.round(width * 0.65));
    height = Math.max(1, Math.round(height * 0.65));
    renderAt(width, height);
    bestUrl = canvas.toDataURL(mime, 0.62);

    if (bestUrl.length > MAX_DATA_IMAGE_URL_CHARS) {
      throw new Error(
        lang === "en"
          ? "Photo is still too large after compression. Try another photo."
          : "Ukuran foto masih terlalu besar. Coba pilih foto lain."
      );
    }

    return { dataUrl: bestUrl, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

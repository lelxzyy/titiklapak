/**
 * Generator kode stand otomatis berdasarkan kode zona kawasan Sunmor/CFD Jogja.
 *
 * Konvensi resmi TitikLapak:
 * - Sunmor UGM: ZONA-A..D -> SM-A001, SM-B012, SM-C018, SM-D016 (3 digit)
 * - Kawasan lain (MGW-A, SSA-B, SDR-A, MLB-B, DNG-A) -> MGW-A05, SSA-B06 (2 digit)
 * - Zona kustom baru dari Admin -> <PREFIX>-001 (3 digit)
 */

export interface ZonePrefixSpec {
  prefix: string;
  padWidth: number;
}

export function getZoneCodePrefix(zoneCode: string): ZonePrefixSpec {
  const clean = zoneCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");

  // Sunmor UGM: ZONA-A -> SM-A (3 digit)
  const ugmMatch = clean.match(/^ZONA-([A-Z0-9]+)$/);
  if (ugmMatch) {
    return { prefix: `SM-${ugmMatch[1]}`, padWidth: 3 };
  }

  // Kawasan lain dengan format <AREA>-<ZONA> mis. MGW-A, SSA-B, SDR-A, MLB-A, DNG-B
  if (/^[A-Z]{2,5}-[A-Z0-9]{1,3}$/.test(clean)) {
    return { prefix: clean, padWidth: 2 };
  }

  // Fallback rapi untuk zona kustom yang ditambahkan admin
  const base = clean.replace(/-+$/, "").slice(0, 6) || "TL";
  return { prefix: `${base}-`, padWidth: 3 };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Menghitung kode stand berikutnya yang unik berdasarkan daftar kode yang sudah ada.
 */
export function computeNextStandCode(
  zoneCode: string,
  existingCodes: string[],
  offset = 0
): string {
  const { prefix, padWidth } = getZoneCodePrefix(zoneCode);
  const rx = new RegExp(`^${escapeRegExp(prefix)}(\\d+)$`, "i");

  let maxNum = 0;
  for (const raw of existingCodes) {
    const m = raw.trim().toUpperCase().match(rx);
    if (!m) continue;
    const num = Number.parseInt(m[1], 10);
    if (Number.isFinite(num) && num > maxNum) {
      maxNum = num;
    }
  }

  const nextNum = maxNum + 1 + Math.max(0, offset);
  return `${prefix}${String(nextNum).padStart(padWidth, "0")}`;
}

/** Format pratinjau singkat untuk UI (mis. "SM-A•••" atau "MGW-A••"). */
export function formatAutoCodePreview(zoneCode: string): string {
  const { prefix, padWidth } = getZoneCodePrefix(zoneCode);
  return `${prefix}${"•".repeat(padWidth)}`;
}

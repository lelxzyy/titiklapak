/**
 * Lokasi/zona/kategori dianggap aktif bila isActive tidak bernilai false
 * (menjaga kompatibilitas dokumen lama yang belum memiliki field isActive).
 */
export function isRecordActive(
  record?: { isActive?: boolean | null } | null
): boolean {
  return record?.isActive !== false;
}

export const isLocationActive = isRecordActive;
export const isZoneActive = isRecordActive;
export const isCategoryActive = isRecordActive;

/** Booth tampil di katalog/peta publik hanya jika disetujui serta kawasan, zona, dan kategorinya aktif. */
export function isStandPubliclyVisible(stand: {
  isVerified: boolean;
  location?: { isActive?: boolean | null } | null;
  zone?: { isActive?: boolean | null } | null;
  category?: { isActive?: boolean | null } | null;
}): boolean {
  return (
    stand.isVerified &&
    isLocationActive(stand.location) &&
    isZoneActive(stand.zone) &&
    isCategoryActive(stand.category)
  );
}

/** Booth yang belum disetujui atau kawasan/zona/kategorinya nonaktif hanya boleh dilihat pemilik dan admin. */
export function canViewStand(
  stand: {
    isVerified: boolean;
    merchantId: string | null;
    location?: { isActive?: boolean | null } | null;
    zone?: { isActive?: boolean | null } | null;
    category?: { isActive?: boolean | null } | null;
  },
  user: { id: string; role: string } | null
): boolean {
  return (
    isStandPubliclyVisible(stand) ||
    user?.role === "ADMIN" ||
    (user !== null && stand.merchantId === user.id)
  );
}

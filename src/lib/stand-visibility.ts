/**
 * Lokasi Sunmor dianggap aktif bila isActive tidak bernilai false
 * (menjaga kompatibilitas dokumen lama yang belum memiliki field isActive).
 */
export function isLocationActive(
  location?: { isActive?: boolean | null } | null
): boolean {
  return location?.isActive !== false;
}

/** Booth yang belum disetujui atau kawasannya nonaktif hanya boleh dilihat pemilik dan admin. */
export function canViewStand(
  stand: {
    isVerified: boolean;
    merchantId: string | null;
    location?: { isActive?: boolean | null } | null;
  },
  user: { id: string; role: string } | null
): boolean {
  return (
    (stand.isVerified && isLocationActive(stand.location)) ||
    user?.role === "ADMIN" ||
    (user !== null && stand.merchantId === user.id)
  );
}

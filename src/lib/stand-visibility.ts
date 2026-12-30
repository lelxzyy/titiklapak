/** Booth yang belum disetujui hanya boleh dilihat pemiliknya dan admin. */
export function canViewStand(
  stand: { isVerified: boolean; merchantId: string | null },
  user: { id: string; role: string } | null
): boolean {
  return (
    stand.isVerified ||
    user?.role === "ADMIN" ||
    (user !== null && stand.merchantId === user.id)
  );
}

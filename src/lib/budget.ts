/**
 * Membaca nominal rupiah dari kalimat bebas, mis. "5 ribu", "20rb", "Rp 7.500", "15k".
 * Mengembalikan null bila tidak ada nominal yang jelas (angka polos di bawah 1.000
 * tanpa satuan diabaikan karena bisa berarti jumlah porsi, jam, dll.).
 */
export function parseBudgetIDR(text: string): number | null {
  const q = text.toLowerCase();

  const withUnit = q.match(/(?<![\w.,])(?:rp\.?\s*)?(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:rb|ribu|k)\b/);
  if (withUnit) {
    return Math.round(Number(withUnit[1].replace(",", ".")) * 1000);
  }

  const plain = q.match(/(?<![\w.,-])(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7})(?![\w-])/);
  if (plain) {
    return Number(plain[1].replace(/[.,]/g, ""));
  }

  return null;
}

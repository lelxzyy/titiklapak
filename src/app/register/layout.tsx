import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Daftar Akun",
  description: "Daftar gratis sebagai Pedagang UMKM atau Pengunjung di TitikLapak Jogja.",
  robots: { index: false, follow: false },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}

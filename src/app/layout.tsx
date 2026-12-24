import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/lib/i18n";
import { Navbar } from "@/components/Navbar";
import { ChatbotWidget } from "@/components/ChatbotWidget";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TitikLapak — Peta Booth UMKM Sunmor UGM",
  description:
    "Temukan booth UMKM Sunmor UGM tanpa muter-muter: katalog menu dan harga, kode stand, pembagian zona, status buka sesuai jadwal, dan estimasi rute jalan kaki.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={poppins.variable}>
      <body className="font-sans text-ink antialiased selection:bg-sun selection:text-ink">
        <LanguageProvider>
          <Navbar />
          {children}
          <ChatbotWidget />
        </LanguageProvider>
      </body>
    </html>
  );
}

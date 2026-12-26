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
  title: "TitikLapak — Peta Booth UMKM Sunmor Yogyakarta",
  description:
    "Temukan booth UMKM di 6 kawasan Sunmor Yogyakarta (UGM, Stadion Maguwoharjo, SSA Bantul, Jl. Jenderal Sudirman, Malioboro, dan Denggung) lengkap dengan kode stand, peta zona jalan, dan rute jalan kaki.",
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

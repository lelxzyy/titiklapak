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

const SITE_TITLE = "TitikLapak — Peta Booth UMKM Sunmor Yogyakarta";
const SITE_DESCRIPTION =
  "Temukan booth UMKM di 6 kawasan Sunmor Yogyakarta (UGM, Stadion Maguwoharjo, SSA Bantul, Jl. Jenderal Sudirman, Malioboro, dan Denggung) lengkap dengan kode stand, peta zona jalan, dan rute jalan kaki.";

export const metadata: Metadata = {
  metadataBase: new URL("https://titiklapak.com"),
  title: {
    default: SITE_TITLE,
    template: "%s | TitikLapak",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "https://titiklapak.com",
    siteName: "TitikLapak",
    locale: "id_ID",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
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

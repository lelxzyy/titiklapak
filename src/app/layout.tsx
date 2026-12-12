import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SMART SUNMOR – Digital Marketplace & Interactive Map UMKM Sunmor UGM",
  description:
    "Explore, discover, and navigate your favorite UMKM stands at Sunday Morning (Sunmor) UGM, Yogyakarta.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={poppins.variable}>
      <body className="font-sans bg-[#E72B2B] text-[#171717] antialiased selection:bg-[#171717] selection:text-[#F5EBDD]">
        {children}
      </body>
    </html>
  );
}

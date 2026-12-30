import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { PrivacyContent } from "@/components/PrivacyContent";

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
  description:
    "Penjelasan transparan mengenai cara TitikLapak mengumpulkan, menggunakan, dan melindungi data lokasi, email, nomor WhatsApp, dan foto yang kamu bagikan.",
};

export default function PrivacyPage() {
  return (
    <Shell>
      <PrivacyContent />
    </Shell>
  );
}

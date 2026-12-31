import Link from "next/link";
import type { Metadata } from "next";
import { T, type DictKey } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Tentang & Bukti Lapangan",
  description:
    "Cerita di balik TitikLapak, hasil survei pengunjung Sunmor Jogja, metode verifikasi booth di lapangan, dan cara kerja peta zona UMKM.",
};
import { Shell } from "@/components/Shell";
import {
  MapPin, Clock, Navigation, Store, ClipboardCheck, MessagesSquare, BadgeCheck,
} from "lucide-react";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-brick">
      <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
      {children}
    </span>
  );
}

const STEPS: Array<{ icon: typeof MapPin; color: string; titleKey: DictKey; bodyKey: DictKey }> = [
  {
    icon: MapPin,
    color: "bg-brick text-white",
    titleKey: "step1Title",
    bodyKey: "step1Body",
  },
  {
    icon: Clock,
    color: "bg-sun text-ink",
    titleKey: "step2Title",
    bodyKey: "step2Body",
  },
  {
    icon: Navigation,
    color: "bg-leaf text-white",
    titleKey: "step3Title",
    bodyKey: "step3Body",
  },
];

export default function AboutPage() {
  return (
    <Shell>
      <section className="py-10 sm:py-14 space-y-12">
        <div className="max-w-3xl">
          <Eyebrow><T k="aboutEyebrow" /></Eyebrow>
          <h1 className="font-display font-black text-4xl sm:text-5xl tracking-tight leading-[1.05] mt-3">
            <T k="aboutTitle1" />
            <span className="text-brick"><T k="aboutTitleAccent" /></span>
          </h1>
          <p className="text-ink-2 text-base sm:text-lg leading-relaxed mt-5">
<T k="aboutDesc1" />
          </p>
          <p className="text-ink-2 leading-relaxed mt-3">
<T k="aboutDesc2" />
          </p>
        </div>

        {/* Bukti: diisi dari survei & turun lapangan, bukan karangan */}
        <div>
          <Eyebrow><T k="evidenceEyebrow" /></Eyebrow>
          <h2 className="font-display font-black text-3xl tracking-tight mt-2 mb-6">
            <T k="evidenceTitle" />
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <article className="min-w-0 bg-paper-2 border-2 border-line rounded-3xl p-5 sm:p-6">
              <ClipboardCheck className="w-7 h-7 text-brick mb-3" />
              <p className="font-display font-black text-3xl"><T k="respondents" /></p>
              <h3 className="font-extrabold mt-1"><T k="surveyTitle" /></h3>
              <p className="text-ink-2 text-sm mt-1">
<T k="surveyBodyAbout" />
              </p>
              <span className="inline-block mt-3 rounded-full bg-[#fff0c2] text-[#7a5600] px-2.5 py-0.5 text-[11px] font-extrabold">
                <T k="fillAfterSurvey" />
              </span>
            </article>
            <article className="min-w-0 bg-paper-2 border-2 border-line rounded-3xl p-5 sm:p-6">
              <MessagesSquare className="w-7 h-7 text-leaf mb-3" />
              <p className="font-display font-black text-3xl">5 dari 11</p>
              <h3 className="font-extrabold mt-1"><T k="visitorVoice" /></h3>
              <p className="text-ink-2 text-sm mt-1">
<T k="visitorQuoteAbout" />
              </p>
              <span className="inline-block mt-3 rounded-full bg-[#fff0c2] text-[#7a5600] px-2.5 py-0.5 text-[11px] font-extrabold">
                <T k="fillAfterInterview" />
              </span>
            </article>
            <article className="min-w-0 bg-paper-2 border-2 border-line rounded-3xl p-5 sm:p-6">
              <Store className="w-7 h-7 text-zone-d mb-3" />
              <p className="font-display font-black text-3xl">1 penjual</p>
              <h3 className="font-extrabold mt-1"><T k="merchantVoice" /></h3>
              <p className="text-ink-2 text-sm mt-1">
<T k="merchantQuoteAbout" />
              </p>
              <span className="inline-block mt-3 rounded-full bg-[#fff0c2] text-[#7a5600] px-2.5 py-0.5 text-[11px] font-extrabold">
                <T k="fillAfterInterview" />
              </span>
            </article>
          </div>
          <div className="flex items-start gap-3 mt-5 bg-card border-2 border-ink rounded-2xl p-5">
            <BadgeCheck className="w-6 h-6 text-leaf shrink-0 mt-0.5" />
            <p className="text-sm text-ink-2 leading-relaxed">
<T k="dataMethod" />
            </p>
          </div>
        </div>

        {/* Cara kerja */}
        <div>
          <Eyebrow><T k="howEyebrow" /></Eyebrow>
          <h2 className="font-display font-black text-3xl tracking-tight mt-2 mb-6">
            <T k="howTitle" />
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((s) => (
              <article key={s.titleKey} className="min-w-0 bg-card border-2 border-ink rounded-3xl p-5 sm:p-6 shadow-[0_4px_0_rgba(23,53,43,0.85)]">
                <div className={`w-11 h-11 rounded-full border-2 border-ink flex items-center justify-center ${s.color}`}>
                  <s.icon className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-lg mt-4"><T k={s.titleKey} /></h3>
                <p className="text-sm text-ink-2 leading-relaxed mt-1.5"><T k={s.bodyKey} /></p>
              </article>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="bg-leaf text-white rounded-3xl p-7 sm:p-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <h2 className="font-display font-black text-3xl tracking-tight">
              <T k="ctaTitle" />
            </h2>
            <p className="text-white/85 mt-2">
<T k="ctaDesc" />
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/discover"
              className="inline-flex items-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-6 py-3 font-extrabold shadow-[0_3px_0_#17352b] hover:-translate-y-px transition-transform whitespace-nowrap"
            >
              <MapPin className="w-4 h-4 shrink-0" /> <T k="findBooth" />
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-full bg-transparent text-white border-2 border-white px-6 py-3 font-extrabold hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Store className="w-4 h-4 shrink-0" /> <T k="registerBooth" />
            </Link>
          </div>
        </div>
      </section>
    </Shell>
  );
}

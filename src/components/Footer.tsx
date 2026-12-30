"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n";
import Link from "next/link";
import { MapPin, Clock, Store } from "lucide-react";

export function Footer() {
  const { t } = useLanguage();
  return (
    <footer className="bg-ink text-[#e9f0e6] mt-4">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 pb-24 md:pb-10 flex flex-col sm:flex-row justify-between gap-8">
        <div className="max-w-md space-y-3">
          <p className="font-display font-black text-2xl text-white">TitikLapak</p>
          <p className="text-sm text-[#c9d8cd] leading-relaxed">
{t("footerDesc")}
          </p>
          <p className="text-sm text-[#c9d8cd] flex items-start gap-2">
            <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-sun" />
            {t("footerAreas")}
          </p>
          <p className="text-sm text-[#c9d8cd] flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0 text-sun" />
            {t("footerSunday")}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-6 sm:gap-10 text-sm">
          <div className="space-y-2.5">
            <p className="font-extrabold text-white">{t("footerExplore")}</p>
            <p><Link href="/discover" className="hover:text-sun">{t("navCatalog")}</Link></p>
            <p><Link href="/map" className="hover:text-sun">{t("navMap")}</Link></p>
            <p><Link href="/quest" className="hover:text-sun">Pasar Quest</Link></p>
            <p><Link href="/saved" className="hover:text-sun">{t("navSavedBooth")}</Link></p>
            <p><Link href="/about" className="hover:text-sun">{t("navAbout")}</Link></p>
            <p><Link href="/privacy" className="hover:text-sun">{t("navPrivacy")}</Link></p>
          </div>
          <div className="space-y-2.5">
            <p className="font-extrabold text-white">{t("footerMerchants")}</p>
            <p>
              <Link href="/register" className="hover:text-sun inline-flex items-center gap-1.5 whitespace-nowrap">
                <Store className="w-4 h-4 shrink-0" /> {t("registerBooth")}
              </Link>
            </p>
            <p><Link href="/login" className="hover:text-sun">{t("footerMerchantLogin")}</Link></p>
            <p className="text-[#c9d8cd] leading-relaxed">
              {t("footerVerified")}
            </p>
          </div>
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 pb-28 md:pb-4 text-xs text-[#c9d8cd] flex flex-col sm:flex-row justify-between gap-2">
          <span>{t("footerCopyright")}</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>{t("footerHonest")}</span>
            <Link href="/privacy" className="underline underline-offset-2 hover:text-sun">
              {t("navPrivacy")}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

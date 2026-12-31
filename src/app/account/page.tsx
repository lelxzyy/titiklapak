"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { clearBookmarkCache } from "@/components/BookmarkButton";
import { useLanguage } from "@/lib/i18n";
import {
  User,
  Mail,
  Bookmark,
  Store,
  ShieldCheck,
  Compass,
  MapPin,
  LogOut,
  LogIn,
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  Award,
  Phone,
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";

interface AccountUser {
  id: string;
  name: string;
  email: string;
  role: "VISITOR" | "MERCHANT" | "ADMIN";
  phone?: string | null;
  isVerified: boolean;
}

export default function AccountPage() {
  const router = useRouter();
  const { t, lang } = useLanguage();
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);

  const [showPwForm, setShowPwForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurPw, setShowCurPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setUser(d?.user ?? null);
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    clearBookmarkCache();
    try {
      window.sessionStorage.removeItem("titiklapak-user");
    } catch {}
    setUser(null);
    router.replace("/");
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwBusy) return;
    setPwError(null);
    setPwSuccess(null);

    if (newPassword.length < 8) {
      setPwError(
        lang === "en"
          ? "New password must be at least 8 characters."
          : "Password baru minimal 8 karakter."
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(
        lang === "en"
          ? "New password confirmation does not match."
          : "Konfirmasi password baru tidak cocok."
      );
      return;
    }

    setPwBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(
          data.error ||
            (lang === "en" ? "Failed to update password." : "Gagal mengganti password.")
        );
        return;
      }
      setPwSuccess(data.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setPwError(t("networkError"));
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <Shell>
      <section className="py-10 sm:py-12 max-w-2xl mx-auto">
        {loading ? (
          <div className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl p-8">
            <LoadingScreen compact subtitle={t("loadingAccount")} />
          </div>
        ) : !user ? (
          <div className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl shadow-[0_4px_0_rgba(23,53,43,0.85)] p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full border-2 border-[#17352B] bg-[#C7432B] text-[#FFFDF7] flex items-center justify-center mx-auto">
              <User className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-black uppercase">{t("notLoggedIn")}</h1>
            <p className="text-xs text-[#17352B]/75 max-w-sm mx-auto">
              {t("notLoggedInDesc")}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-2 border-[#17352B] px-7 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B]"
              >
                <LogIn className="w-4 h-4" /> {t("loginNow")}
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full bg-[#FBF3DF] text-[#17352B] border-2 border-[#17352B] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D]"
              >
                {t("registerAccount")}
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl shadow-[0_4px_0_rgba(23,53,43,0.85)] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[1.5px] border-[#17352B] pb-5">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full border-2 border-[#17352B] bg-[#C7432B] text-[#FFFDF7] flex items-center justify-center shrink-0">
                  {user.role === "ADMIN" ? (
                    <ShieldCheck className="w-6 h-6" />
                  ) : user.role === "MERCHANT" ? (
                    <Store className="w-6 h-6" />
                  ) : (
                    <User className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <span className="inline-block rounded-full border border-[#17352B] bg-[#F2A81D] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                    {user.role === "ADMIN"
                      ? "Admin"
                      : user.role === "MERCHANT"
                      ? t("roleMerchant")
                      : t("roleVisitor")}
                  </span>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-1">
                    {user.name}
                  </h1>
                  <p className="text-xs font-medium text-[#17352B]/75 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> {user.email}
                  </p>
                  {user.phone && (
                    <p className="text-xs font-medium text-[#17352B]/75 flex items-center gap-1.5 mt-0.5">
                      <Phone className="w-3.5 h-3.5" /> {user.phone}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#17352B]/70">
                {user.role === "ADMIN"
                  ? lang === "en"
                    ? "Admin Menu"
                    : "Menu Admin"
                  : user.role === "MERCHANT"
                  ? lang === "en"
                    ? "Merchant Menu"
                    : "Menu Pedagang"
                  : t("accountMenu")}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {user.role === "ADMIN" && (
                  <>
                    <Link
                      href="/admin"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#C7432B] transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" /> {t("adminConsole")}
                    </Link>
                    <Link
                      href="/map"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                    >
                      <MapPin className="w-4 h-4 text-[#C7432B]" />{" "}
                      {lang === "en" ? "Monitor Zone Map" : "Pantau Peta & Zona"}
                    </Link>
                    <Link
                      href="/discover"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                    >
                      <Compass className="w-4 h-4" />{" "}
                      {lang === "en" ? "All Booth Catalog" : "Katalog Semua Booth"}
                    </Link>
                  </>
                )}

                {user.role === "MERCHANT" && (
                  <>
                    <Link
                      href="/merchant"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#F2A81D] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
                    >
                      <Store className="w-4 h-4" /> {t("merchantDashboard")}
                    </Link>
                    <Link
                      href="/map"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                    >
                      <MapPin className="w-4 h-4 text-[#C7432B]" />{" "}
                      {lang === "en" ? "Booth Location Map" : "Peta Lokasi Stand"}
                    </Link>
                    <Link
                      href="/discover"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                    >
                      <Compass className="w-4 h-4" />{" "}
                      {lang === "en" ? "Booth Catalog" : "Katalog Booth"}
                    </Link>
                  </>
                )}

                {user.role === "VISITOR" && (
                  <>
                    <Link
                      href="/saved"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                    >
                      <Bookmark className="w-4 h-4 text-[#C7432B]" /> {t("navSavedBooth")}
                    </Link>
                    <Link
                      href="/quest"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                    >
                      <Award className="w-4 h-4 text-leaf" /> Sunmor Quest
                    </Link>
                    <Link
                      href="/map"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                    >
                      <MapPin className="w-4 h-4 text-[#C7432B]" /> {t("navMap")}
                    </Link>
                    <Link
                      href="/discover"
                      className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
                    >
                      <Compass className="w-4 h-4" /> {t("exploreUmkm")}
                    </Link>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowPwForm((v) => !v);
                    setPwError(null);
                    setPwSuccess(null);
                  }}
                  className="flex items-center gap-2.5 rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[#17352B] p-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors cursor-pointer text-left"
                >
                  <KeyRound className="w-4 h-4 text-leaf" />
                  {lang === "en" ? "Change Password" : "Ganti Password"}
                </button>
              </div>
            </div>

            {/* Form Ganti Password */}
            {showPwForm && (
              <form
                onSubmit={handleChangePassword}
                className="rounded-2xl border border-line bg-paper-2 p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">
                    {lang === "en" ? "Update Account Password" : "Perbarui Password Akun"}
                  </h2>
                </div>

                {pwError && (
                  <p role="alert" className="rounded-xl bg-[#f8e2dc] text-[#8d2c19] border border-brick/50 px-3.5 py-2.5 text-xs font-medium">
                    {pwError}
                  </p>
                )}
                {pwSuccess && (
                  <p role="status" className="rounded-xl bg-[#dff2e4] text-[#11603f] border border-leaf/50 px-3.5 py-2.5 text-xs font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{pwSuccess}</span>
                  </p>
                )}

                <div className="space-y-1">
                  <label htmlFor="acc-cur-pw" className="block text-xs font-medium text-ink">
                    {lang === "en" ? "Current Password" : "Password Saat Ini"}
                  </label>
                  <div className="relative">
                    <input
                      id="acc-cur-pw"
                      type={showCurPw ? "text" : "password"}
                      required
                      maxLength={128}
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder={lang === "en" ? "Enter your current password" : "Masukkan password saat ini"}
                      className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-line bg-card text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurPw((v) => !v)}
                      aria-label={showCurPw ? t("hidePassword") : t("showPassword")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-ink-2/70 hover:text-ink cursor-pointer"
                    >
                      {showCurPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="acc-new-pw" className="block text-xs font-medium text-ink">
                      {lang === "en" ? "New Password" : "Password Baru"}
                    </label>
                    <div className="relative">
                      <input
                        id="acc-new-pw"
                        type={showNewPw ? "text" : "password"}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={lang === "en" ? "Min. 8 characters" : "Minimal 8 karakter"}
                        className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-line bg-card text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        aria-label={showNewPw ? t("hidePassword") : t("showPassword")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-ink-2/70 hover:text-ink cursor-pointer"
                      >
                        {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="acc-confirm-pw" className="block text-xs font-medium text-ink">
                      {lang === "en" ? "Confirm New Password" : "Ulangi Password Baru"}
                    </label>
                    <input
                      id="acc-confirm-pw"
                      type={showNewPw ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={lang === "en" ? "Re-enter new password" : "Ketik ulang password baru"}
                      className="w-full h-11 px-3.5 rounded-xl border border-line bg-card text-sm text-ink placeholder:text-ink-2/50 focus:outline-none focus:border-leaf"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={pwBusy}
                    className="h-10 px-5 rounded-xl bg-leaf text-white border-2 border-ink text-xs font-semibold shadow-[0_2px_0_#17352b] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {pwBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {lang === "en" ? "Save New Password" : "Simpan Password Baru"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPwForm(false)}
                    className="h-10 px-4 rounded-xl bg-card text-ink border border-line text-xs font-semibold cursor-pointer"
                  >
                    {t("dCancel")}
                  </button>
                </div>
              </form>
            )}

            <div className="pt-4 border-t-[1.5px] border-[#17352B]/20">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-11 rounded-full border-2 border-[#17352B] bg-[#C7432B] text-[#FFFDF7] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#17352B] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> {t("logoutFull")}
              </button>
            </div>
          </div>
        )}
      </section>
    </Shell>
  );
}

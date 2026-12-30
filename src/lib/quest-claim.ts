/** Klaim stempel dari browser, dipakai halaman Quest, detail booth, dan peta. */

export type ClaimResult = { ok: true } | { ok: false; error: string };

export async function claimQuestStamp(input: {
  standCode: string;
  lat: number;
  lng: number;
  accuracy: number;
  lang: "id" | "en";
}): Promise<ClaimResult> {
  const fallbackError =
    input.lang === "en"
      ? "The stamp could not be saved. Please try again."
      : "Stempel gagal disimpan. Coba lagi sebentar.";
  try {
    const res = await fetch("/api/quest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.ok) return { ok: true };
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.error || fallbackError };
  } catch {
    return { ok: false, error: fallbackError };
  }
}

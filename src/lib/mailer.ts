import crypto from "crypto";

export interface SendOtpResult {
  ok: boolean;
  mode: "resend" | "brevo" | "dev" | "unconfigured";
  error?: string;
}

function getOtpSecret(): string {
  return (
    process.env.JWT_SECRET?.trim() ||
    "titiklapak-dev-otp-secret-change-in-production"
  );
}

export function hashOtpCode(email: string, otp: string): string {
  const normalized = email.trim().toLowerCase();
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${normalized}:${otp.trim()}`)
    .digest("hex");
}

export function verifyOtpHash(
  email: string,
  otp: string,
  expectedHash: string
): boolean {
  const candidate = hashOtpCode(email, otp);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function sendOtpEmail(params: {
  to: string;
  name: string;
  otp: string;
  lang: "id" | "en";
  purpose?: "reset" | "register";
}): Promise<SendOtpResult> {
  const { to, name, otp, lang, purpose = "reset" } = params;
  const from =
    process.env.MAIL_FROM?.trim() ||
    "TitikLapak <noreply@mail.titiklapak.com>";

  const isRegister = purpose === "register";

  const subject = isRegister
    ? lang === "en"
      ? `Verify Your TitikLapak Email: ${otp}`
      : `Kode Verifikasi Akun TitikLapak: ${otp}`
    : lang === "en"
    ? `Your TitikLapak Password Reset OTP: ${otp}`
    : `Kode OTP Reset Password TitikLapak: ${otp}`;

  const text = isRegister
    ? lang === "en"
      ? `Hi ${name},\n\nYour TitikLapak registration verification code is: ${otp}\nThis code expires in 10 minutes. Ignore this email if you didn't sign up.`
      : `Halo ${name},\n\nKode OTP verifikasi pendaftaran TitikLapak kamu adalah: ${otp}\nKode ini berlaku selama 10 menit. Abaikan email ini jika kamu tidak mendaftar.`
    : lang === "en"
    ? `Hi ${name},\n\nYour TitikLapak password reset OTP code is: ${otp}\nThis code expires in 10 minutes. If you didn't request this, ignore this email.`
    : `Halo ${name},\n\nKode OTP reset password TitikLapak kamu adalah: ${otp}\nKode ini berlaku selama 10 menit. Jika kamu tidak meminta reset password, abaikan email ini.`;

  const heading = isRegister
    ? lang === "en"
      ? "Verify Your Email"
      : "Verifikasi Email Akun"
    : lang === "en"
    ? "Password Reset OTP"
    : "Kode OTP Reset Password";

  const intro = isRegister
    ? lang === "en"
      ? `Hi <strong>${name}</strong>, enter this 6-digit code to finish creating your TitikLapak account:`
      : `Halo <strong>${name}</strong>, masukkan kode 6 digit berikut untuk menyelesaikan pendaftaran akun TitikLapak kamu:`
    : lang === "en"
    ? `Hi <strong>${name}</strong>, use the 6-digit code below to reset your password:`
    : `Halo <strong>${name}</strong>, masukkan kode 6 digit berikut untuk mengatur ulang password kamu:`;

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://titiklapak.com"
  ).replace(/\/+$/, "");
  const logoUrl = `${siteUrl}/titiklapak-logo-teal.png`;

  const html = `
    <div style="font-family: 'Poppins', Arial, sans-serif; background:#fbf3df; padding:24px; color:#17352b;">
      <div style="max-width:460px; margin:0 auto; background:#fffdf7; border:2px solid #17352b; border-radius:20px; padding:24px;">
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;">
          <tr>
            <td style="vertical-align:middle; padding-right:10px;">
              <img src="${logoUrl}" alt="TitikLapak" width="36" height="36" style="display:block; width:36px; height:36px; border-radius:10px; border:1.5px solid #17352b; background:#fbf3df;" />
            </td>
            <td style="vertical-align:middle;">
              <div style="font-size:15px; font-weight:800; line-height:1.1; color:#17352b;">TitikLapak</div>
              <div style="font-size:10px; font-weight:700; letter-spacing:0.14em; color:#c7432b; text-transform:uppercase;">Sunmor Jogja</div>
            </td>
          </tr>
        </table>
        <h2 style="margin:0 0 12px; font-size:20px; font-weight:800;">${heading}</h2>
        <p style="margin:0 0 16px; font-size:14px; line-height:1.6;">${intro}</p>
        <div style="background:#fbf3df; border:2px dashed #17352b; border-radius:14px; padding:14px; text-align:center; font-size:28px; font-weight:900; letter-spacing:0.25em; color:#17352b; margin-bottom:16px;">
          ${otp}
        </div>
        <p style="margin:0; font-size:12px; color:#31584c;">${
          lang === "en"
            ? "Valid for 10 minutes. Ignore this email if you didn't request this."
            : "Berlaku selama 10 menit. Abaikan email ini jika kamu tidak merasa memintanya."
        }</p>
      </div>
    </div>
  `;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const idempotencyKey = `otp-${crypto.randomUUID()}`;
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendKey}`,
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify({ from, to: [to], subject, html, text }),
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) {
          return { ok: true, mode: "resend" };
        }
        const body = await res.text().catch(() => "");
        console.error("Resend error:", res.status, body.slice(0, 200));

        // Retry only on 429 or 5xx; never retry other 4xx client errors
        const retryable = res.status === 429 || res.status >= 500;
        if (!retryable || attempt === maxAttempts) {
          return { ok: false, mode: "resend", error: "Resend API failed" };
        }
        const retryAfterHeader = res.headers.get("retry-after");
        const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const delayMs =
          !Number.isNaN(retryAfterSec) && retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 5000)
            : 400 * attempt;
        await new Promise((r) => setTimeout(r, delayMs));
      } catch (err) {
        console.error("Resend fetch error:", err);
        if (attempt === maxAttempts) {
          return { ok: false, mode: "resend", error: "Resend network error" };
        }
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }

  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    const emailMatch = from.match(/<([^>]+)>/);
    const senderEmail = emailMatch ? emailMatch[1] : from;
    const senderName = emailMatch
      ? from.replace(/<[^>]+>/, "").trim() || "TitikLapak"
      : "TitikLapak";
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": brevoKey,
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: to, name }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        console.error("Brevo error:", res.status, body.slice(0, 200));
        return { ok: false, mode: "brevo", error: "Brevo API failed" };
      }
      return { ok: true, mode: "brevo" };
    } catch (err) {
      console.error("Brevo fetch error:", err);
      return { ok: false, mode: "brevo", error: "Brevo network error" };
    }
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(`[DEV OTP] ${to} -> ${otp}`);
    return { ok: true, mode: "dev" };
  }

  return {
    ok: false,
    mode: "unconfigured",
    error: "Email service is not configured",
  };
}

export async function sendPasswordResetOtpEmail(params: {
  to: string;
  name: string;
  otp: string;
  lang: "id" | "en";
}): Promise<SendOtpResult> {
  return sendOtpEmail({ ...params, purpose: "reset" });
}

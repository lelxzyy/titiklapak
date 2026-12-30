import type { SessionUser } from "@/lib/auth";
import {
  asStrictString,
  isSafePersonName,
  isSafePhoneInput,
  isValidEmailStrict,
  isValidMerchantWhatsApp,
} from "@/lib/validators";

export interface ValidatedRegisterFields {
  name: string;
  email: string;
  password: string;
  role: SessionUser["role"];
  phone: string | null;
}

export function validateRegisterFields(
  body: Record<string, unknown>,
  lang: "id" | "en"
):
  | { ok: true; data: ValidatedRegisterFields }
  | { ok: false; error: string; status: number } {
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return {
      ok: false,
      status: 400,
      error:
        lang === "en"
          ? "Unable to process registration."
          : "Pendaftaran tidak dapat diproses.",
    };
  }

  if (!isSafePersonName(body.name)) {
    return {
      ok: false,
      status: 400,
      error:
        lang === "en"
          ? "Please enter a valid name (2–80 characters, no special HTML symbols)."
          : "Nama lengkap wajib 2–80 karakter dan tanpa simbol HTML/khusus.",
    };
  }
  const name = body.name.trim();

  if (!isValidEmailStrict(body.email)) {
    return {
      ok: false,
      status: 400,
      error:
        lang === "en"
          ? "Please enter a valid email address."
          : "Format email tidak valid.",
    };
  }
  const email = body.email.trim().toLowerCase();

  const password = asStrictString(body.password);
  if (password === null) {
    return {
      ok: false,
      status: 400,
      error:
        lang === "en"
          ? "Invalid password format."
          : "Format password tidak valid.",
    };
  }

  const rawRole = asStrictString(body.role);
  const requestedRole = (rawRole ?? "MERCHANT").trim().toUpperCase();
  if (requestedRole !== "VISITOR" && requestedRole !== "MERCHANT") {
    return {
      ok: false,
      status: 400,
      error:
        lang === "en" ? "Invalid account type." : "Tipe akun tidak valid.",
    };
  }
  const role: SessionUser["role"] = requestedRole;

  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  if (role === "MERCHANT") {
    if (!rawPhone) {
      return {
        ok: false,
        status: 400,
        error:
          lang === "en"
            ? "WhatsApp number is required for merchant accounts."
            : "Nomor WhatsApp wajib diisi untuk akun pedagang.",
      };
    }
    if (!isValidMerchantWhatsApp(rawPhone)) {
      return {
        ok: false,
        status: 400,
        error:
          lang === "en"
            ? "Please enter a valid WhatsApp number (9–15 digits)."
            : "Masukkan nomor WhatsApp aktif yang valid (9–15 digit).",
      };
    }
  } else if (!isSafePhoneInput(body.phone)) {
    return {
      ok: false,
      status: 400,
      error:
        lang === "en"
          ? "Invalid WhatsApp number format."
          : "Format nomor WhatsApp tidak valid.",
    };
  }

  const phone = rawPhone
    ? rawPhone.replace(/[^0-9+\-\s()]/g, "").slice(0, 20)
    : null;

  if (password.length < 6 || password.length > 128) {
    return {
      ok: false,
      status: 400,
      error:
        lang === "en"
          ? "Password must be between 6 and 128 characters."
          : "Password minimal 6 karakter (maks. 128 karakter).",
    };
  }

  return { ok: true, data: { name, email, password, role, phone } };
}

"use client";

import React, { useRef } from "react";

interface OtpInputProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  id?: string;
}

export function OtpInput({
  value,
  onChange,
  disabled = false,
  id = "otp-box-0",
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  const setDigitAt = (index: number, char: string) => {
    const arr = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
    arr[index] = char;
    onChange(arr.join(""));
  };

  const handleChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigitAt(index, "");
      return;
    }

    if (clean.length > 1) {
      const next = (value.slice(0, index) + clean)
        .replace(/\D/g, "")
        .slice(0, 6);
      onChange(next);
      const focusIdx = Math.min(5, index + clean.length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigitAt(index, clean);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "Backspace") {
      if (digits[index]) {
        e.preventDefault();
        setDigitAt(index, "");
      } else if (index > 0) {
        e.preventDefault();
        setDigitAt(index - 1, "");
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    onChange(pasted);
    const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
    inputRefs.current[focusIdx]?.focus();
  };

  return (
    <div
      className="grid grid-cols-6 gap-2 sm:gap-2.5"
      role="group"
      aria-label="Kode OTP 6 digit"
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          id={idx === 0 ? id : undefined}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          maxLength={6}
          disabled={disabled}
          value={digit}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={`Digit ${idx + 1}`}
          className="h-12 sm:h-13 w-full rounded-xl border-2 border-line bg-paper-2 text-center text-lg sm:text-xl font-black text-ink focus:outline-none focus:border-leaf focus:bg-white transition-colors disabled:opacity-60"
        />
      ))}
    </div>
  );
}

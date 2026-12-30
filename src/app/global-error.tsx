"use client";

import React from "react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background: "#FBF3DF",
          color: "#17352B",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: "440px",
            width: "100%",
            background: "#FFFDF7",
            border: "2px solid #17352B",
            borderRadius: "24px",
            padding: "32px 24px",
            textAlign: "center",
            boxShadow: "0 6px 0 rgba(23, 53, 43, 0.88)",
          }}
        >
          <p
            style={{
              margin: "0 0 8px",
              fontSize: "12px",
              fontWeight: 800,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#C7432B",
            }}
          >
            TitikLapak
          </p>
          <h1 style={{ margin: "0 0 10px", fontSize: "24px", fontWeight: 800 }}>
            Terjadi gangguan tak terduga
          </h1>
          <p style={{ margin: "0 0 22px", fontSize: "14px", color: "#31584C", lineHeight: 1.5 }}>
            Silakan muat ulang halaman untuk melanjutkan penjelajahan Sunmor Jogja.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              height: "44px",
              padding: "0 24px",
              borderRadius: "999px",
              border: "2px solid #17352B",
              background: "#17624A",
              color: "#FFFFFF",
              fontSize: "14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Muat Ulang
          </button>
        </div>
      </body>
    </html>
  );
}

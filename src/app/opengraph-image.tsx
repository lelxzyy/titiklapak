import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "TitikLapak — Peta Digital Booth UMKM 6 Kawasan Sunmor Jogja";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #FBF3DF 0%, #F5E6C4 100%)",
          color: "#17352B",
          fontFamily: "sans-serif",
          border: "12px solid #17352B",
          boxSizing: "border-box",
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "18px",
                background: "#17624A",
                border: "4px solid #17352B",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#F2A81D",
                fontSize: "34px",
                fontWeight: 900,
              }}
            >
              TL
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "34px", fontWeight: 900, letterSpacing: "-0.02em" }}>
                TitikLapak
              </span>
              <span style={{ fontSize: "18px", fontWeight: 700, color: "#C7432B" }}>
                PETA BOOTH UMKM SUNMOR YOGYAKARTA
              </span>
            </div>
          </div>

          <div
            style={{
              background: "#F2A81D",
              border: "3px solid #17352B",
              borderRadius: "999px",
              padding: "10px 24px",
              fontSize: "20px",
              fontWeight: 800,
            }}
          >
            6 Kawasan Aktif Jogja
          </div>
        </div>

        {/* Main headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 900,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <span>Cari booth Sunmor,</span>
            <span style={{ color: "#C7432B" }}>langsung ketemu rutenya.</span>
          </div>
          <p
            style={{
              fontSize: "25px",
              color: "#31584C",
              margin: 0,
              lineHeight: 1.4,
            }}
          >
            Katalog UMKM berkode stand, peta zona koridor jalan, stok & jadwal buka, Budget Hunter, dan Pasar Quest di Jogja.
          </p>
        </div>

        {/* Bottom feature pills + domain */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", gap: "12px" }}>
            {["Sunmor UGM", "Maguwoharjo", "SSA Bantul", "Malioboro", "Sudirman", "Denggung"].map(
              (area) => (
                <span
                  key={area}
                  style={{
                    background: "#FFFDF7",
                    border: "2.5px solid #17352B",
                    borderRadius: "999px",
                    padding: "8px 16px",
                    fontSize: "16px",
                    fontWeight: 800,
                  }}
                >
                  {area}
                </span>
              )
            )}
          </div>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 900,
              color: "#17624A",
            }}
          >
            titiklapak.com
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}

import { ImageResponse } from "next/og";
import { LOGO_GLYPH_PATH } from "@/components/brand/logo";
import { SHARE_IMAGE_ALT } from "@/lib/site";

// Used for og:image and (via the summary_large_image card) the X/Twitter preview.
export const alt = SHARE_IMAGE_ALT;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const HIGHLIGHTS = [
  "Night duty allowance",
  "Travel allowance",
  "CR & leave balances",
  "Monthly bills",
];

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 80px",
          color: "white",
          background: "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 132,
              height: 132,
              borderRadius: 32,
              background: "rgba(255,255,255,0.16)",
              border: "2px solid rgba(255,255,255,0.35)",
            }}
          >
            <svg width="88" height="88" viewBox="0 0 24 24">
              <path fill="#ffffff" fillRule="nonzero" d={LOGO_GLYPH_PATH} />
            </svg>
          </div>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 800, letterSpacing: -2 }}>EWMS</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 36 }}>
          <div style={{ display: "flex", fontSize: 60, fontWeight: 700, lineHeight: 1.1 }}>
            Your personal railway HR notebook
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {HIGHLIGHTS.map((text) => (
              <div
                key={text}
                style={{
                  display: "flex",
                  fontSize: 24,
                  padding: "10px 20px",
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.18)",
                }}
              >
                {text}
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", fontSize: 24, color: "rgba(255,255,255,0.8)" }}>
          An independent app for your own records. Not affiliated with Indian Railways.
        </div>
      </div>
    ),
    { ...size },
  );
}

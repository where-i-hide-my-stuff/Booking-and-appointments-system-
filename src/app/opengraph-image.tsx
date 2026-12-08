import { ImageResponse } from "next/og";

export const alt = "Online clinic booking";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const name = process.env.NEXT_PUBLIC_CLINIC_NAME ?? "Cedar Family Clinic";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "#0f766e",
          color: "white",
        }}
      >
        <div style={{ fontSize: 34, opacity: 0.85 }}>Online booking</div>
        <div style={{ fontSize: 88, fontWeight: 700, marginTop: 12 }}>{name}</div>
        <div style={{ fontSize: 40, marginTop: 24, opacity: 0.9 }}>Pick a doctor, pick a time, done.</div>
      </div>
    ),
    size,
  );
}

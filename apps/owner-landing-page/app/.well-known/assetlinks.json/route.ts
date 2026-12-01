import { NextResponse } from "next/server";

export async function GET() {
  const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return NextResponse.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.hairxsalon.app",
          sha256_cert_fingerprints:
            fingerprints.length > 0 ? fingerprints : ["SHA256_CERT_FINGERPRINT_HERE"],
        },
      },
    ],
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}

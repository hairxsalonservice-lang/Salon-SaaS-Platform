"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Smartphone } from "lucide-react";

export default function SalonRedirectClient({ salonId }: { salonId: string }) {
  const deepLink = `hairx://salon/${encodeURIComponent(salonId)}`;
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    setAttempted(true);
    const timer = setTimeout(() => {
      window.location.href = deepLink;
    }, 150);
    return () => clearTimeout(timer);
  }, [deepLink]);

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-white dark:bg-[#09090b]">
      <div className="w-full max-w-md rounded-3xl border border-[#e5e5ea] dark:border-zinc-800 bg-white dark:bg-zinc-950 p-8 text-center shadow-sm space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#ff6082]/10 text-[#ff6082] flex items-center justify-center mx-auto">
          <Smartphone size={28} />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#ff6082]">
            HairX Salon
          </p>
          <h1 className="text-2xl font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
            Opening in HairX App
          </h1>
          <p className="text-sm text-[#6e6e73] dark:text-zinc-400">
            {attempted
              ? "If the app didn't open automatically, tap the button below to view this salon and book your appointment."
              : "Redirecting you to the HairX mobile app..."}
          </p>
        </div>

        <div className="space-y-3 pt-2">
          <a
            href={deepLink}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#ff6082] hover:bg-[#e54d6d] text-white font-semibold py-3.5 px-5 text-sm transition-colors"
          >
            <ExternalLink size={16} />
            Open in HairX App
          </a>

          <p className="text-xs text-[#86868b] dark:text-zinc-500">
            Salon ID: <span className="font-mono">{salonId}</span>
          </p>
        </div>
      </div>
    </main>
  );
}

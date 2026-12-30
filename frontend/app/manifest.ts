import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Ledger", short_name: "Ledger", start_url: "/", display: "standalone", background_color: "#0b0d17", theme_color: "#0b0d17",
    icons: [192, 512].map(s => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })) };
}

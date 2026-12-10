import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cook with nex — recipe videos you can cook from",
    short_name: "Cook with nex",
    description: "Paste a recipe video. Get an honest recipe card and nex, a friendly companion who cooks along with you, hands-free.",
    start_url: "/",
    display: "standalone",
    background_color: "#fff7e9",
    theme_color: "#b94e2d",
    orientation: "portrait",
    categories: ["food", "lifestyle"],
    icons: [
      { src: "/nex-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/nex-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/nex-icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Share a reel/video link from another app straight into nex (useful for Instagram in P1).
    share_target: {
      action: "/share",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  } as MetadataRoute.Manifest;
}

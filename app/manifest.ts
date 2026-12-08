import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Grandma's Kitchen — recipe videos you can cook from",
    short_name: "Dadi's Kitchen",
    description: "Paste a recipe video. Get an honest recipe card and a warm Dadi who cooks along with you, hands-free.",
    start_url: "/",
    display: "standalone",
    background_color: "#fff8ec",
    theme_color: "#b9400f",
    orientation: "portrait",
    categories: ["food", "lifestyle"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
    // Share a reel/video link from another app straight into Dadi (useful for Instagram in P1).
    share_target: {
      action: "/share",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  } as MetadataRoute.Manifest;
}

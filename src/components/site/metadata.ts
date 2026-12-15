import type { Metadata } from "next";
import { BRAND } from "./config";

/**
 * Metadata for one public page. A page that sets `openGraph` replaces the root layout's object completely,
 * so the share title, URL and image are all set here. Without this, every page shared as the home page.
 */
export function pageMetadata({ path, title, description, absoluteTitle = false }: { path: string; title: string; description: string; absoluteTitle?: boolean }): Metadata {
  const shareTitle = absoluteTitle ? title : `${title} | ${BRAND}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", locale: "en_IN", siteName: BRAND, url: path, title: shareTitle, description, images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: shareTitle }] },
    twitter: { card: "summary_large_image", title: shareTitle, description, images: ["/opengraph-image"] },
  };
}

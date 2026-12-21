import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";

// Lists every public page so search engines and AI agents can find
// all fairs without crawling link by link. Private areas (admin,
// payment, invoices, portals, passes) are deliberately left out.

export const revalidate = 3600;

const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL || "https://fairs.iaesgujarat.org";

const STATIC_PATHS = [
  "",
  "/register",
  "/register/university",
  "/register/institution",
  "/register/campus-host",
  "/student",
  "/subscribe",
  "/guide",
  "/privacy",
  "/terms",
  "/data-deletion",
];

// Same visibility rule as /fair/[fairId]: everything except DRAFT
// renders publicly. Archived/cancelled fairs are left out of the map.
const LISTED_STATUSES = [
  "PUBLISHED",
  "REGISTRATION_CLOSED",
  "ONGOING",
  "COMPLETED",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = STATIC_PATHS.map((p) => ({
    url: `${SITE_URL}${p}`,
    changeFrequency: p === "" ? "daily" : "monthly",
    priority: p === "" ? 1 : 0.5,
  }));

  let fairEntries: MetadataRoute.Sitemap = [];
  try {
    const supabase = createClient();
    const { data } = await supabase
      .from("fairs")
      .select("*")
      .in("status", LISTED_STATUSES);
    fairEntries = (data ?? []).map((f) => ({
      url: `${SITE_URL}/fair/${f.id}`,
      changeFrequency: f.status === "COMPLETED" ? "yearly" : "daily",
      priority: f.status === "COMPLETED" ? 0.3 : 0.9,
    }));
  } catch {
    // DB hiccup → still serve the static pages.
  }

  return [...staticEntries, ...fairEntries];
}

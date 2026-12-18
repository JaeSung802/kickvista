import type { MetadataRoute } from "next";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { AI_ANALYSIS_LISTED } from "@/lib/analysis/visibility";
import { createPublicClient } from "@/lib/supabase/server";
import { logSupabaseFailure } from "@/lib/supabase/errors";

// Community posts change the list: rebuild at most hourly (cookie-free read, so this stays cached).
export const revalidate = 3600;

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.kickvista.com";
const LOCALES  = ["ko", "en"] as const;

// Must match the actual route slugs used in app/[locale]/league/[slug]/
const LEAGUE_SLUGS = [
  "premier-league",
  "la-liga",
  "bundesliga",
  "serie-a",
  "ligue-1",
  "champions-league",
] as const;

const TEAM_SLUGS = Object.keys(TEAM_REGISTRY);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now     = new Date();
  const entries: MetadataRoute.Sitemap = [];

  // ── Homepages — priority 1.0 ───────────────────────────────────────────────
  for (const locale of LOCALES) {
    entries.push({
      url: `${BASE_URL}/${locale}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    });
  }

  // ── League overview pages — priority 0.9 ──────────────────────────────────
  for (const locale of LOCALES) {
    for (const slug of LEAGUE_SLUGS) {
      entries.push({ url: `${BASE_URL}/${locale}/league/${slug}`,           lastModified: now, changeFrequency: "daily", priority: 0.9 });
      entries.push({ url: `${BASE_URL}/${locale}/league/${slug}/fixtures`,  lastModified: now, changeFrequency: "daily", priority: 0.9 });
      entries.push({ url: `${BASE_URL}/${locale}/league/${slug}/standings`, lastModified: now, changeFrequency: "daily", priority: 0.9 });
      entries.push({ url: `${BASE_URL}/${locale}/league/${slug}/results`,   lastModified: now, changeFrequency: "daily", priority: 0.9 });
    }
  }

  // ── Team pages — priority 0.8 ──────────────────────────────────────────────
  for (const locale of LOCALES) {
    entries.push({
      url: `${BASE_URL}/${locale}/team`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    });
    for (const slug of TEAM_SLUGS) {
      entries.push({
        url: `${BASE_URL}/${locale}/team/${slug}`,
        lastModified: now,
        changeFrequency: "daily",
        priority: 0.8,
      });
    }
  }

  // ── Analysis + Community + Transfer Center — priority 0.8 ─────────────────
  for (const locale of LOCALES) {
    if (AI_ANALYSIS_LISTED) entries.push({ url: `${BASE_URL}/${locale}/analysis`,  lastModified: now, changeFrequency: "daily",  priority: 0.8 });
    entries.push({ url: `${BASE_URL}/${locale}/community`, lastModified: now, changeFrequency: "hourly", priority: 0.8 });
    entries.push({ url: `${BASE_URL}/${locale}/transfers`, lastModified: now, changeFrequency: "daily",  priority: 0.8 });
  }

  // ── Community posts (visible ones, newest first) — priority 0.6 ────────────
  // A failed read leaves them out; the rest of the sitemap is still served.
  // lastModified = created_at: updated_at also moves on every view, like and comment.
  const { data: posts, error } = await createPublicClient()
    .from("community_posts")
    .select("id, created_at")
    .eq("is_hidden", false)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) logSupabaseFailure("sitemap posts", error);
  for (const post of posts ?? []) {
    for (const locale of LOCALES) {
      entries.push({ url: `${BASE_URL}/${locale}/community/post/${post.id}`, lastModified: new Date(post.created_at), changeFrequency: "weekly", priority: 0.6 });
    }
  }

  // ── Attendance — priority 0.7 ──────────────────────────────────────────────
  for (const locale of LOCALES) {
    entries.push({ url: `${BASE_URL}/${locale}/attendance`, lastModified: now, changeFrequency: "daily", priority: 0.7 });
  }

  // ── Legal pages — priority 0.4 ────────────────────────────────────────────
  for (const locale of LOCALES) {
    entries.push({ url: `${BASE_URL}/${locale}/about`,   lastModified: now, changeFrequency: "monthly", priority: 0.5 });
    entries.push({ url: `${BASE_URL}/${locale}/faq`,     lastModified: now, changeFrequency: "monthly", priority: 0.5 });
    entries.push({ url: `${BASE_URL}/${locale}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.4 });
    entries.push({ url: `${BASE_URL}/${locale}/terms`,   lastModified: now, changeFrequency: "monthly", priority: 0.4 });
  }

  // ── Search — excluded from sitemap (noIndex, dynamic) ────────────────────
  // /search?q=... is intentionally omitted; the page itself sets noIndex: true

  return entries;
}

import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.kickvista.com";

// Transfer Center filter URLs (?league=, ?team= …): each one renders on the server and all canonicalize to
// /transfers, so bots get the plain page only (prefix match: "/ko/transfers" itself stays allowed).
const TRANSFER_FILTERS = ["/ko/transfers?", "/en/transfers?"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/ko/auth/",   "/en/auth/",
          "/ko/mypage",  "/en/mypage",
          "/ko/profile", "/en/profile",
          "/ko/admin/",  "/en/admin/",
          ...TRANSFER_FILTERS,
        ],
      },
      {
        userAgent: "Googlebot",
        allow: "/",
        disallow: ["/api/", "/ko/admin/", "/en/admin/", ...TRANSFER_FILTERS],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}

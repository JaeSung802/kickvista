/**
 * AdSense configuration — the single place that decides whether any ad
 * renders. Read ONLY from Server Components (layouts, pages, the server ad
 * components); Client Components receive the resolved `AdUnit` as plain
 * data props, never this module or its functions.
 *
 * An ad unit renders only when ALL of these hold:
 *  1. the deployment is production — `VERCEL_ENV` wins when set (so a Vercel
 *     Preview build, whose NODE_ENV is also "production", stays disabled);
 *     otherwise `NODE_ENV === "production"` (non-Vercel hosting)
 *  2. `ADSENSE_ENABLED` is exactly "true"
 *  3. `NEXT_PUBLIC_ADSENSE_ID` matches /^ca-pub-\d+$/
 *  4. that unit's slot ID matches /^\d+$/
 *
 * Invalid values are never trimmed-to-fit, corrected or logged — the unit
 * (or every unit, for a bad client ID) simply doesn't render.
 */

export type AdUnitKind = "banner" | "rectangle" | "inContent" | "anchor";

/** Resolved, render-ready ad unit — plain, serializable data. */
export interface AdUnit {
  clientId: string;
  slot: string;
}

type Env = Record<string, string | undefined>;

const SLOT_ENV_VARS: Record<AdUnitKind, string> = {
  banner:    "NEXT_PUBLIC_ADSENSE_SLOT_BANNER",
  rectangle: "NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE",
  inContent: "NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT",
  anchor:    "NEXT_PUBLIC_ADSENSE_SLOT_ANCHOR",
};

const CLIENT_ID_PATTERN = /^ca-pub-\d+$/;
const SLOT_ID_PATTERN = /^\d+$/;

/** Trims surrounding ASCII whitespace only; empty/"undefined"/"null" → null. */
function normalizeEnvValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
  if (trimmed === "" || trimmed === "undefined" || trimmed === "null") return null;
  return trimmed;
}

export function parseAdsenseClientId(value: unknown): string | null {
  const normalized = normalizeEnvValue(value);
  return normalized !== null && CLIENT_ID_PATTERN.test(normalized) ? normalized : null;
}

export function parseAdsenseSlotId(value: unknown): string | null {
  const normalized = normalizeEnvValue(value);
  return normalized !== null && SLOT_ID_PATTERN.test(normalized) ? normalized : null;
}

export function isAdsenseProductionEnvironment(env: Env): boolean {
  const vercelEnv = env.VERCEL_ENV;
  if (vercelEnv !== undefined && vercelEnv !== "") return vercelEnv === "production";
  return env.NODE_ENV === "production";
}

/** The validated publisher ID when ads may render in this environment, else null. */
export function resolveAdsenseClientId(env: Env): string | null {
  if (!isAdsenseProductionEnvironment(env)) return null;
  if (env.ADSENSE_ENABLED !== "true") return null;
  return parseAdsenseClientId(env.NEXT_PUBLIC_ADSENSE_ID);
}

/**
 * The render-ready unit for `kind`, or null. `slotOverride`, when given,
 * replaces the kind's env slot and is validated the same way — an invalid
 * override disables only this unit.
 */
export function resolveAdUnit(env: Env, kind: AdUnitKind, slotOverride?: string): AdUnit | null {
  const clientId = resolveAdsenseClientId(env);
  if (clientId === null) return null;
  const slot = parseAdsenseSlotId(slotOverride !== undefined ? slotOverride : env[SLOT_ENV_VARS[kind]]);
  return slot === null ? null : { clientId, slot };
}

// Runtime accessors. Env vars are listed explicitly (not `process.env`
// passed whole) so each NEXT_PUBLIC_* reference stays static.
function runtimeEnv(): Env {
  return {
    VERCEL_ENV: process.env.VERCEL_ENV,
    NODE_ENV: process.env.NODE_ENV,
    ADSENSE_ENABLED: process.env.ADSENSE_ENABLED,
    NEXT_PUBLIC_ADSENSE_ID: process.env.NEXT_PUBLIC_ADSENSE_ID,
    NEXT_PUBLIC_ADSENSE_SLOT_BANNER: process.env.NEXT_PUBLIC_ADSENSE_SLOT_BANNER,
    NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE: process.env.NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE,
    NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT: process.env.NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT,
    NEXT_PUBLIC_ADSENSE_SLOT_ANCHOR: process.env.NEXT_PUBLIC_ADSENSE_SLOT_ANCHOR,
  };
}

export function getAdsenseClientId(): string | null {
  return resolveAdsenseClientId(runtimeEnv());
}

export function getAdUnit(kind: AdUnitKind, slotOverride?: string): AdUnit | null {
  return resolveAdUnit(runtimeEnv(), kind, slotOverride);
}

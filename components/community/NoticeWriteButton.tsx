"use client";

import { useEffect, useState } from "react";
import { hasAuthCookie } from "@/lib/auth-cookie";
import { btnPrimary } from "@/components/ui/kv";
import type { Locale } from "@/lib/i18n";

/** "Write notice" for admins. The notice page is cached, so the role is read here; the write page and server actions check it again. */
export default function NoticeWriteButton({ locale, label }: { locale: Locale; label: string }) {
  const [admin, setAdmin] = useState(false);

  useEffect(() => {
    if (!hasAuthCookie()) return; // signed out: no request
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAdmin(d?.user?.isAdmin === true))
      .catch(() => {});
  }, []);

  if (!admin) return null;
  return <a href={`/${locale}/community/write?category=notice`} className={btnPrimary}>+ {label}</a>;
}

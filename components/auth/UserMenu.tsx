"use client";

import { useState, useRef, useEffect } from "react";
import LoginButton from "./LoginButton";
import { createClient } from "@/lib/supabase/client";
import { MemberName, UserAvatar, TitleBadge } from "@/components/ui/UserAvatar";
import type { AvatarLook } from "@/lib/cosmetics";

interface UserMenuProps {
  user: {
    nickname: string;
    avatarBorderColor?: string;
    titleBadge?: string;
    nameStyle?: string;
    avatar?: AvatarLook;
  } | null;
  locale: "ko" | "en";
}

const t = {
  en: { myPage: "My Page", shop: "Point Shop", settings: "Settings", signOut: "Sign Out" },
  ko: { myPage: "마이페이지", shop: "포인트 상점", settings: "설정", signOut: "로그아웃" },
};

export default function UserMenu({ user, locale }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const tx = t[locale];

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  async function handleSignOut() {
    setOpen(false);
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = `/${locale}`;
  }

  if (!user) return <LoginButton locale={locale} />;

  return (
    <div ref={ref} className="relative inline-block">
      {/* Trigger */}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 bg-white border border-gray-200 rounded-full hover:border-gray-300 hover:bg-gray-50 transition-colors cursor-pointer"
      >
        <UserAvatar name={user.nickname} avatar={user.avatar} border={user.avatarBorderColor} size={28} />
        <span className="max-w-32 truncate text-sm font-semibold text-gray-900"><MemberName name={user.nickname} look={user.nameStyle} /></span>
        <TitleBadge title={user.titleBadge} isKo={locale === "ko"} />

        {/* Chevron */}
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className={`ml-0.5 text-gray-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
        <div className="card absolute top-[calc(100%+6px)] right-0 min-w-44 p-1.5 z-100 shadow-lg">
          {[
            { label: tx.myPage,   href: `/${locale}/mypage` },
            { label: tx.shop,     href: `/${locale}/shop` },
            { label: tx.settings, href: `/${locale}/settings` },
          ].map((item) => (
            <a key={item.href} href={item.href} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-gray-700 no-underline transition-colors hover:bg-gray-100 hover:text-gray-900">
              {item.label}
            </a>
          ))}

          <div className="h-px bg-gray-100 my-1" />

          <button
            onClick={handleSignOut}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
          >
            {tx.signOut}
          </button>
        </div>
      )}
    </div>
  );
}

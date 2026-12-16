"use client";

import { usePathname } from "next/navigation";
import { LinkTabs } from "@/components/ui/kv";

interface NavItem {
  href: string;
  label: string;
}

interface AdminNavProps {
  items: NavItem[];
  role: string;
  isKo: boolean;
}

export default function AdminNav({ items, role, isKo }: AdminNavProps) {
  const pathname = usePathname();

  return (
    <div className="border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="flex items-center gap-2 pt-4 text-[13px] font-bold text-gray-900">
          {isKo ? "운영 관리" : "Admin"}
          <span className="rounded-md bg-brand-navy px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
            {role === "admin" ? (isKo ? "관리자" : "Admin") : (isKo ? "모더레이터" : "Moderator")}
          </span>
        </p>
        <div className="-mb-px">
          <LinkTabs label={isKo ? "관리 메뉴" : "Admin menu"} items={items.map((i) => ({ ...i, active: i.href === pathname }))} />
        </div>
      </div>
    </div>
  );
}

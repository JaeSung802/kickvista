import { BrandMark } from "@/components/ui/BrandMark";

/** One line only: the site's sections are in the header and the bottom tab bar. Privacy / terms / contact stay reachable from every page. */
export default function Footer({ locale }: { locale: "ko" | "en" }) {
  const isKo = locale === "ko";
  const links = [
    { label: isKo ? "소개" : "About", href: `/${locale}/about` },
    { label: isKo ? "개인정보처리방침" : "Privacy Policy", href: `/${locale}/privacy` },
    { label: isKo ? "이용약관" : "Terms of Service", href: `/${locale}/terms` },
    { label: "FAQ", href: `/${locale}/faq` },
    { label: isKo ? "문의하기" : "Contact", href: `/${locale}/faq#contact` },
  ];
  return (
    <footer className="border-t border-gray-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <a href={`/${locale}`} aria-label="KickVista" className="tap shrink-0"><BrandMark size={24} /></a>
          <p className="text-xs leading-relaxed text-gray-500">
            © 2026 KickVista. {isKo ? "축구 데이터는 오락 목적으로 제공됩니다." : "Football data is provided for entertainment purposes only."}
          </p>
        </div>
        <nav aria-label={isKo ? "사이트 정보" : "Site information"}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {links.map((l) => (
              <li key={l.label}><a href={l.href} className="tap text-xs font-medium text-gray-600 hover:text-gray-900">{l.label}</a></li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}

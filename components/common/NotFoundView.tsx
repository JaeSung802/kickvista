/**
 * Shared 404 content (KickVista design standard). not-found.tsx files receive no route params, so the
 * locale is never guessed: Korean and English are both shown, each with its own `lang`, and every link is offered
 * in both languages. `links` adds route-specific ways back (e.g. the league list for an unknown league).
 */
import { focusRing } from "@/components/ui/kv";

export default function NotFoundView({ ko = "페이지를 찾을 수 없습니다", en = "Page not found", links = [], state = "not-found" }: {
  ko?: string; en?: string; state?: string;
  links?: { ko: { href: string; label: string }; en: { href: string; label: string } }[];
}) {
  const all = [...links, { ko: { href: "/ko", label: "홈으로" }, en: { href: "/en", label: "Home" } }];
  return (
    <main className="min-h-[60vh] bg-gray-100">
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <div role="status" data-state={state} className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
          <p aria-hidden="true" className="text-4xl font-extrabold tracking-tight text-gray-200">404</p>
          <h1 lang="ko" className="text-lg font-extrabold text-gray-900">{ko}</h1>
          <p lang="en" className="text-sm text-gray-500">{en}</p>
          <div className="mt-4 grid w-full max-w-sm grid-cols-2 gap-2 text-sm font-semibold">
            {all.map((l) => (
              <div key={l.ko.href} className="contents">
                <a lang="ko" href={l.ko.href} className={`rounded-xl border border-gray-200 px-3 py-2 text-gray-800 hover:border-gray-300 hover:bg-gray-50 ${focusRing}`}>{l.ko.label}</a>
                <a lang="en" href={l.en.href} className={`rounded-xl border border-gray-200 px-3 py-2 text-gray-800 hover:border-gray-300 hover:bg-gray-50 ${focusRing}`}>{l.en.label}</a>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

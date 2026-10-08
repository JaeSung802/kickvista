// Shared 404 content for app/global-not-found.tsx and the route-level
// not-found.tsx boundaries. not-found files receive no route params, so the
// locale is never guessed: both languages are shown, each with its own `lang`.
// Provides the page's single <main>; the locale layout does not render one.
export default function LocalizedNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col items-center justify-center gap-2 px-4 py-24 text-center">
      <h1 className="m-0 text-5xl font-extrabold text-gray-900">404</h1>
      <p lang="ko" className="m-0 text-sm text-gray-600">
        페이지를 찾을 수 없습니다.
      </p>
      <p lang="en" className="m-0 text-sm text-gray-500">
        Page not found.
      </p>
    </main>
  );
}

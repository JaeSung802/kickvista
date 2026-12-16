import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { ChevronRightIcon } from "@/components/ui/icons";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const loc = locale as Locale;
  return buildMetadata({
    locale: loc,
    title: loc === "ko" ? "자주 묻는 질문·문의" : "FAQ & Contact",
    description:
      loc === "ko"
        ? "출석 포인트, 등급, 상점, 커뮤니티, 계정에 관해 자주 묻는 질문과 문의 방법을 안내합니다."
        : "Answers about attendance points, ranks, the shop, the community and your account, and how to contact us.",
    path: "/faq",
  });
}

type QA = { q: string; a: string };
type Group = { title: string; items: QA[] };

// Numbers below must match supabase/attendance-checkin-rpc.sql and lib/ranks.ts.
const KO: Group[] = [
  {
    title: "출석·포인트",
    items: [
      { q: "출석 체크는 언제 초기화되나요?", a: "매일 오전 9시(한국 시간)에 새 날짜로 바뀝니다. 하루에 한 번 출석할 수 있어요." },
      { q: "출석하면 포인트를 얼마나 받나요?", a: "기본 10점에 연속 출석 보너스가 붙습니다. 3일 연속 +5점, 7일 +15점, 14일 +30점, 30일 이상 +100점으로 하루 최대 110점입니다. 하루라도 빠지면 연속 기록은 1일부터 다시 시작합니다." },
      { q: "등급은 어떻게 정해지나요?", a: "지금까지 모은 포인트로 정해집니다. 브론즈 0점, 실버 100점, 골드 500점, 플래티넘 2,000점, 레전드 5,000점부터입니다. 상점에서 포인트를 써도 등급은 내려가지 않아요." },
      { q: "포인트를 현금으로 바꿀 수 있나요?", a: "아니요. 포인트는 킥비스타 안에서만 쓰는 활동 점수이고 금전적 가치가 없습니다." },
    ],
  },
  {
    title: "상점·응원 투표",
    items: [
      { q: "상점에서는 무엇을 살 수 있나요?", a: "모은 포인트로 내 캐릭터에 입힐 유니폼 같은 꾸미기 아이템을 살 수 있습니다. 산 아이템은 상점에서 ‘사용하기’를 눌러 바로 적용할 수 있어요." },
      { q: "응원 투표는 어떻게 하나요?", a: "로그인한 뒤 경기 화면에서 홈 승·무승부·원정 승 중 하나를 고르면 됩니다. 경기 시작 전까지는 언제든 바꿀 수 있고, 포인트는 주어지지 않습니다." },
    ],
  },
  {
    title: "커뮤니티",
    items: [
      { q: "내가 쓴 글을 고치거나 지우고 싶어요.", a: "본인이 쓴 글은 글 화면의 메뉴에서 수정하거나 삭제할 수 있습니다." },
      { q: "부적절한 글이나 댓글을 봤어요.", a: "글·댓글의 신고 버튼을 눌러 주세요. 운영자가 확인한 뒤 이용약관에 따라 삭제하거나 이용을 제한합니다." },
    ],
  },
  {
    title: "계정·데이터",
    items: [
      { q: "비밀번호를 잊어버렸어요.", a: "로그인 화면의 \"비밀번호를 잊으셨나요?\"를 누르면 재설정 메일을 보내 드립니다." },
      { q: "회원 탈퇴는 어떻게 하나요?", a: "설정 화면 맨 아래의 ‘회원 탈퇴’에서 직접 할 수 있습니다. 계정·프로필·포인트·출석 기록·상점 아이템은 삭제되고, 작성한 글과 댓글은 작성자가 ‘탈퇴한 회원’으로 표시된 채 남습니다. 지우고 싶은 글은 탈퇴 전에 직접 삭제해 주세요." },
      { q: "경기 결과나 순위가 실제와 달라요.", a: "데이터는 외부 축구 데이터 제공사에서 받아 주기적으로 갱신하기 때문에 조금 늦게 반영될 수 있습니다. 시간이 지나도 다르면 해당 페이지 주소와 함께 알려 주세요." },
    ],
  },
];

const EN: Group[] = [
  {
    title: "Attendance & points",
    items: [
      { q: "When does the daily check-in reset?", a: "Every day at 00:00 UTC (09:00 in Korea). You can check in once a day." },
      { q: "How many points do I get?", a: "10 points per check-in, plus a streak bonus: +5 from 3 days in a row, +15 from 7, +30 from 14 and +100 from 30, so up to 110 a day. Miss a day and the streak starts again from 1." },
      { q: "How are ranks decided?", a: "By the points you have collected: Bronze from 0, Silver from 100, Gold from 500, Platinum from 2,000 and Legend from 5,000. Spending points in the shop never lowers your rank." },
      { q: "Can I exchange points for money?", a: "No. Points are activity points for use on KickVista only and have no monetary value." },
    ],
  },
  {
    title: "Shop & fan vote",
    items: [
      { q: "What can I buy in the shop?", a: "Cosmetic items such as kits for your character, paid for with points. Click “Use” on an item you own to put it on." },
      { q: "How does the fan vote work?", a: "Sign in, open a match and pick home win, draw or away win. You can change your pick until kick-off. The vote gives no points." },
    ],
  },
  {
    title: "Community",
    items: [
      { q: "How do I edit or delete my post?", a: "Open your post and use its menu to edit or delete it." },
      { q: "I saw an inappropriate post or comment.", a: "Use the report button on it. An admin reviews every report and removes content or restricts accounts under our Terms of Service." },
    ],
  },
  {
    title: "Account & data",
    items: [
      { q: "I forgot my password.", a: "Click \"Forgot password?\" on the sign-in page and we will email you a reset link." },
      { q: "How do I delete my account?", a: "Use “Delete account” at the bottom of Settings. Your account, profile, points, check-in history and shop items are deleted; your posts and comments stay, shown as by “Deleted user”. Delete any posts you want gone before you leave." },
      { q: "A score or table looks wrong.", a: "Data comes from a third-party provider and is refreshed regularly, so it can lag a little. If it is still wrong later, send us the page address." },
    ],
  },
];

export default async function FaqPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const isKo = locale === "ko";
  const title = isKo ? "자주 묻는 질문·문의" : "FAQ & Contact";
  const groups = isKo ? KO : EN;

  return (
    <main className="bg-gray-50 min-h-screen">
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex items-center gap-2 text-sm text-gray-400 mb-3">
            <a href={`/${locale}`} className="hover:text-emerald-600 transition-colors no-underline">
              {isKo ? "홈" : "Home"}
            </a>
            <span>/</span>
            <span className="text-gray-600">{title}</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">{title}</h1>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="text-lg font-bold text-gray-900 mb-3">{g.title}</h2>
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm divide-y divide-gray-100">
              {g.items.map((it) => (
                <details key={it.q} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-sm font-semibold text-gray-900 hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
                    {it.q}
                    <ChevronRightIcon className="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-90" />
                  </summary>
                  <p className="px-6 pb-5 text-sm leading-relaxed text-gray-700">{it.a}</p>
                </details>
              ))}
            </div>
          </section>
        ))}

        <section id="contact" className="scroll-mt-24 bg-emerald-50 border border-emerald-200 rounded-xl px-6 py-5">
          <h2 className="text-base font-bold text-emerald-900 mb-2">{isKo ? "문의하기" : "Contact us"}</h2>
          <p className="text-sm text-emerald-800">
            {isKo
              ? "위에서 답을 찾지 못했다면 이메일로 보내 주세요. 오류 제보라면 아래 내용을 함께 적어 주시면 빨리 확인할 수 있어요."
              : "Didn't find your answer? Email us. For a bug report, including the following helps us check it quickly."}
          </p>
          <ul className="mt-2 list-disc pl-5 text-sm text-emerald-800 space-y-0.5">
            <li>{isKo ? "가입한 이메일 주소 (계정 관련 문의일 때)" : "The email you signed up with (for account questions)"}</li>
            <li>{isKo ? "문제가 생긴 페이지 주소" : "The address of the page with the problem"}</li>
            <li>{isKo ? "사용한 기기·브라우저와 화면 캡처" : "Your device and browser, and a screenshot"}</li>
          </ul>
          <a
            href="mailto:hanjs802@gmail.com"
            className="mt-3 inline-block text-sm font-bold text-emerald-700 hover:text-emerald-900 transition-colors"
          >
            hanjs802@gmail.com
          </a>
        </section>
      </div>
    </main>
  );
}

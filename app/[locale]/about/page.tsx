import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";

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
    title: loc === "ko" ? "킥비스타 소개" : "About KickVista",
    description:
      loc === "ko"
        ? "킥비스타는 유럽 주요 리그의 경기 일정, 결과, 순위와 팬 커뮤니티를 한곳에 모은 축구 정보 사이트입니다."
        : "KickVista brings fixtures, results, standings and a fan community for Europe's top football leagues together in one place.",
    path: "/about",
  });
}

export default async function AboutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const isKo = locale === "ko";
  const title = isKo ? "킥비스타 소개" : "About KickVista";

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

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm">
          <div className="p-8 sm:p-10">
            {isKo ? <KoContent locale={locale} /> : <EnContent locale={locale} />}
          </div>
        </div>

        <div className="mt-8 bg-emerald-50 border border-emerald-200 rounded-xl px-6 py-5">
          <p className="text-sm font-semibold text-emerald-800 mb-1">{isKo ? "문의" : "Contact"}</p>
          <p className="text-sm text-emerald-700">
            {isKo
              ? "서비스 이용, 오류 제보, 제휴 문의는 아래 이메일로 보내 주세요."
              : "For questions, bug reports or partnership enquiries, email us at:"}
          </p>
          <a
            href="mailto:hanjs802@gmail.com"
            className="text-sm font-bold text-emerald-700 hover:text-emerald-900 transition-colors mt-1 inline-block"
          >
            hanjs802@gmail.com
          </a>
        </div>
      </div>
    </main>
  );
}

const H2 = "text-lg font-bold text-gray-900 mb-3";
const LINK = "text-emerald-600 hover:underline";

function EnContent({ locale }: { locale: string }) {
  return (
    <div className="space-y-8 text-sm leading-relaxed text-gray-700">
      <section>
        <h2 className={H2}>What is KickVista?</h2>
        <p>
          KickVista is a football information site for fans of Europe&apos;s top leagues. Fixtures,
          results, standings, team and player pages, transfers and a fan community all live in one
          place, in Korean and English.
        </p>
      </section>

      <section>
        <h2 className={H2}>What you can do here</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Follow fixtures, results and standings for the Premier League, La Liga, Bundesliga, Serie A, Ligue 1 and the Champions League</li>
          <li>Check match details, team squads and player stats</li>
          <li>See the latest moves in the <a href={`/${locale}/transfers`} className={LINK}>Transfer Center</a></li>
          <li>Talk football with other fans in the <a href={`/${locale}/community`} className={LINK}>community</a> and vote for your side before a match</li>
          <li>Check in daily on the <a href={`/${locale}/attendance`} className={LINK}>attendance</a> page to collect points, then spend them on kits for your character in the shop</li>
        </ul>
      </section>

      <section>
        <h2 className={H2}>Where the data comes from</h2>
        <p>
          Match and player data is supplied by a third-party football data provider and refreshed
          regularly. It can occasionally be delayed or contain errors, so please treat it as
          information for entertainment only.
        </p>
      </section>

      <section>
        <h2 className={H2}>What KickVista is not</h2>
        <p>
          KickVista is not a betting service. Points have no monetary value and cannot be exchanged
          for cash. Nothing on this site is betting advice.
        </p>
      </section>

      <section>
        <h2 className={H2}>Policies</h2>
        <p>
          Please read our <a href={`/${locale}/terms`} className={LINK}>Terms of Service</a> and{" "}
          <a href={`/${locale}/privacy`} className={LINK}>Privacy Policy</a>. Service news is posted
          on the <a href={`/${locale}/notice`} className={LINK}>notice board</a>, and common questions are answered in the <a href={`/${locale}/faq`} className={LINK}>FAQ</a>.
        </p>
      </section>
    </div>
  );
}

function KoContent({ locale }: { locale: string }) {
  return (
    <div className="space-y-8 text-sm leading-relaxed text-gray-700">
      <section>
        <h2 className={H2}>킥비스타는 어떤 곳인가요?</h2>
        <p>
          킥비스타는 유럽 주요 리그를 좋아하는 팬을 위한 축구 정보 사이트입니다. 경기 일정과 결과,
          순위, 팀·선수 정보, 이적 소식, 팬 커뮤니티를 한곳에서 한국어와 영어로 볼 수 있습니다.
        </p>
      </section>

      <section>
        <h2 className={H2}>이런 걸 할 수 있어요</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>프리미어리그, 라리가, 분데스리가, 세리에A, 리그앙, 챔피언스리그의 일정·결과·순위 확인</li>
          <li>경기 상세, 팀 선수단, 선수 기록 확인</li>
          <li><a href={`/${locale}/transfers`} className={LINK}>이적센터</a>에서 최근 이적 소식 확인</li>
          <li><a href={`/${locale}/community`} className={LINK}>커뮤니티</a>에서 다른 팬들과 이야기하고, 경기 전 응원 투표 참여</li>
          <li><a href={`/${locale}/attendance`} className={LINK}>출석 체크</a>로 포인트를 모아 상점에서 캐릭터 유니폼 구매</li>
        </ul>
      </section>

      <section>
        <h2 className={H2}>데이터는 어디서 오나요?</h2>
        <p>
          경기·선수 데이터는 외부 축구 데이터 제공사에서 받아 주기적으로 갱신합니다. 가끔 늦게
          반영되거나 오류가 있을 수 있으니 오락용 정보로 참고해 주세요.
        </p>
      </section>

      <section>
        <h2 className={H2}>킥비스타는 베팅 서비스가 아닙니다</h2>
        <p>
          포인트에는 금전적 가치가 없고 현금으로 바꿀 수 없습니다. 사이트의 어떤 내용도 베팅 조언이
          아닙니다.
        </p>
      </section>

      <section>
        <h2 className={H2}>정책 안내</h2>
        <p>
          <a href={`/${locale}/terms`} className={LINK}>이용약관</a>과{" "}
          <a href={`/${locale}/privacy`} className={LINK}>개인정보처리방침</a>을 확인해 주세요.
          서비스 소식은 <a href={`/${locale}/notice`} className={LINK}>공지사항</a>에, 자주 묻는 질문은 <a href={`/${locale}/faq`} className={LINK}>FAQ</a>에 정리해 두었습니다.
        </p>
      </section>
    </div>
  );
}

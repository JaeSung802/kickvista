import { notFound, redirect } from "next/navigation";
import { ChevronRightIcon, CoinIcon, EyeIcon, ThumbUpIcon } from "@/components/ui/icons";
import { LinkTabs, PageContainer, PageHeader, SectionTitle, StateBox, btnPrimary, btnSecondary, focusRing } from "@/components/ui/kv";
import { PitchLines } from "@/components/ui/PitchLines";
import { Character, bodyPanel } from "@/components/ui/Character";
import { MemberName, UserAvatar, TeamTag, TitleBadge, RankLabel } from "@/components/ui/UserAvatar";
import { cardStyle } from "@/lib/cosmetics";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import AdSidebar from "@/components/ads/AdSidebar";
import AttendanceWidget from "@/components/attendance/AttendanceWidget";
import { ATTENDANCE_CHECKIN_PAUSED, ATTENDANCE_RESUME_NOTICE } from "@/lib/attendance-pause";
import type { Metadata } from "next";
import { getServerUser, getServerProfile } from "@/lib/auth";
import { getMyCheckInStatus } from "@/lib/attendance";
import { teamTag } from "@/lib/football/teamTag";
import { RANKS, collectedPoints, getRank, getProgressToNextRank } from "@/lib/ranks";
import { createClient } from "@/lib/supabase/server";
import { SUPPORTED_LEAGUES } from "@/lib/football/constants";

export const dynamic = "force-dynamic";

// ─── Metadata ─────────────────────────────────────────────────────────────────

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
    title: loc === "ko" ? "마이페이지" : "My Page",
    description:
      loc === "ko"
        ? "나의 프로필, 출석 체크, 포인트, 활동 내역을 확인하세요."
        : "View your profile, attendance, points, and activity history.",
    path: "/mypage",
    noIndex: true,
  });
}

// ─── Real data helpers ────────────────────────────────────────────────────────
// Each one throws on a failed read: the page then says so instead of showing "0" or "nothing yet".

async function fetchMyPosts(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("community_posts")
    .select("id, title, view_count, like_count, created_at")
    .eq("author_id", userId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error || !data) throw error ?? new Error("no data");
  return data.map((r) => ({
    id: r.id as string,
    title: r.title as string,
    views: (r.view_count as number) ?? 0,
    likes: (r.like_count as number) ?? 0,
    date: (r.created_at as string).split("T")[0],
  }));
}

async function fetchMyComments(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("community_comments")
    .select("id, content, post_id, created_at, post:community_posts!post_id(id, title)")
    .eq("author_id", userId)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error || !data) throw error ?? new Error("no data");
  return data.map((r) => {
    const post = (Array.isArray(r.post) ? r.post[0] : r.post) as { id: string; title: string } | null;
    return {
      id: r.id as string,
      postId: (post?.id ?? r.post_id) as string,
      postTitle: post?.title ?? "",
      excerpt: (r.content as string).slice(0, 80),
      date: (r.created_at as string).split("T")[0],
    };
  });
}

async function fetchPointsHistory(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_logs")
    .select("attendance_date, points_earned")
    .eq("user_id", userId)
    .order("attendance_date", { ascending: false })
    .limit(10);
  if (error || !data) throw error ?? new Error("no data");
  return data.map((r) => ({ date: (r.attendance_date as string).slice(0, 10), points: (r.points_earned as number) ?? 10 }));
}

async function fetchThisMonthPoints(userId: string) {
  const supabase = await createClient();
  const now = new Date();
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const { data, error } = await supabase
    .from("attendance_logs")
    .select("points_earned")
    .eq("user_id", userId)
    .gte("attendance_date", monthStart);
  if (error || !data) throw error ?? new Error("no data");
  return data.reduce((sum, r) => sum + ((r.points_earned as number) ?? 10), 0);
}

async function fetchCounts(userId: string) {
  const supabase = await createClient();
  const [posts, comments] = await Promise.all([
    supabase.from("community_posts").select("id", { count: "exact", head: true }).eq("author_id", userId).is("deleted_at", null),
    supabase.from("community_comments").select("id", { count: "exact", head: true }).eq("author_id", userId).eq("is_deleted", false),
  ]);
  if (posts.count === null || comments.count === null) throw posts.error ?? comments.error ?? new Error("no count");
  return { posts: posts.count, comments: comments.count };
}

const okOrNull = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === "fulfilled" ? r.value : null);

// ─── Sub-components ───────────────────────────────────────────────────────────

type MyPost = Awaited<ReturnType<typeof fetchMyPosts>>[number];

const moreLink = "tap inline-flex shrink-0 items-center gap-0.5 rounded text-xs font-semibold text-gray-500 hover:text-gray-900";
const rowLink = "block px-4 py-3.5 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 sm:px-5";

/** List card body for "loaded / nothing yet / could not be read". */
function ListCard<T>({ items, empty, isKo, children }: { items: T[] | null; empty: string; isKo: boolean; children: (item: T, i: number) => React.ReactNode }) {
  if (!items?.length) {
    return (
      <p role={items ? undefined : "alert"} data-list-state={items ? "empty" : "error"} className="card px-4 py-8 text-center text-sm text-gray-500">
        {items ? empty : isKo ? "불러오지 못했습니다. 잠시 후 새로고침해 주세요." : "Could not be loaded. Please refresh in a moment."}
      </p>
    );
  }
  return <ul className="card divide-y divide-gray-100 overflow-hidden">{items.map((item, i) => <li key={i}>{children(item, i)}</li>)}</ul>;
}

function PostRow({ p, loc }: { p: MyPost; loc: Locale }) {
  const isKo = loc === "ko";
  return (
    <a href={`/${loc}/community/post/${p.id}`} className={rowLink}>
      <span className="block truncate text-[15px] font-semibold text-gray-900">{p.title}</span>
      <span className="mt-1 flex items-center gap-3 text-xs tabular-nums text-gray-500">
        {p.date}
        <span className="flex items-center gap-1"><ThumbUpIcon className="h-3 w-3" /><span className="sr-only">{isKo ? "추천 " : "likes "}</span>{p.likes}</span>
        <span className="flex items-center gap-1"><EyeIcon className="h-3 w-3" /><span className="sr-only">{isKo ? "조회 " : "views "}</span>{p.views.toLocaleString()}</span>
      </span>
    </a>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function MyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { locale } = await params;
  const { tab } = await searchParams;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";
  // Old tabs: "settings" duplicated /settings, "stats" repeated the overview.
  if (tab === "settings") redirect(`/${loc}/settings`);
  if (tab === "stats") redirect(`/${loc}/mypage`);
  const isActivity = tab === "activity";

  const supabaseUser = await getServerUser();

  if (!supabaseUser) {
    return (
      <main className="min-h-[70vh] bg-gray-50 pb-16">
        <PageContainer width="auth">
          <PageHeader title={isKo ? "마이페이지" : "My Page"} />
          <StateBox kind="login" title={isKo ? "로그인이 필요합니다" : "Sign in to see your page"}
            action={<>
              <a href={`/${loc}/auth/login`} className={btnPrimary}>{isKo ? "로그인" : "Sign in"}</a>
              <a href={`/${loc}/auth/signup`} className={btnSecondary}>{isKo ? "회원가입" : "Create account"}</a>
            </>}>
            {isKo ? "출석 포인트와 등급, 내가 쓴 글을 한곳에서 볼 수 있습니다." : "Your points, rank and posts in one place."}
          </StateBox>
        </PageContainer>
      </main>
    );
  }

  const [profileR, myPostsR, myCommentsR, pointsHistoryR, thisMonthPointsR, countsR, checkInStatusR] = await Promise.allSettled([
    getServerProfile(supabaseUser.id),
    fetchMyPosts(supabaseUser.id),
    fetchMyComments(supabaseUser.id),
    fetchPointsHistory(supabaseUser.id),
    fetchThisMonthPoints(supabaseUser.id),
    fetchCounts(supabaseUser.id),
    getMyCheckInStatus(),
  ]);
  const profile = okOrNull(profileR);
  const myPosts = okOrNull(myPostsR);
  const counts  = okOrNull(countsR);
  const monthPoints = okOrNull(thisMonthPointsR);
  // Streak and "checked in today" come only from the trusted status RPC;
  // when it fails they stay unknown (null) instead of using legacy values.
  const checkInStatus = checkInStatusR.status === "fulfilled" && checkInStatusR.value.ok ? checkInStatusR.value : null;

  const nickname = profile?.nickname ?? supabaseUser.email?.split("@")[0] ?? "fan";
  const points   = profile?.total_points ?? null;
  const collected = profile ? collectedPoints(profile) : null; // ranks do not drop when points are spent
  const rank     = collected === null ? null : getRank(collected);
  const nextRank = rank ? RANKS[RANKS.indexOf(rank) + 1] ?? null : null;
  const progress = collected === null ? 0 : getProgressToNextRank(collected);
  const favLeague = profile?.favorite_league ? SUPPORTED_LEAGUES.find((l) => l.slug === profile.favorite_league) ?? null : null;
  const joined = profile ? new Date(profile.created_at).toLocaleDateString(isKo ? "ko-KR" : "en-GB", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Seoul" }) : "—";

  const statList = [
    { label: isKo ? "연속 출석" : "Streak", value: checkInStatus?.streak },
    { label: isKo ? "이번 달 포인트" : "This month", value: monthPoints },
    { label: isKo ? "게시글" : "Posts", value: counts?.posts },
    { label: isKo ? "댓글" : "Comments", value: counts?.comments },
  ];

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <PageContainer className="flex flex-col gap-6 pt-6">

        {/* Profile — the page's one bold surface, same as the player page and the match header */}
        <section className="scoreboard rounded-3xl px-5 py-6 sm:px-8 sm:py-8" style={cardStyle(profile?.profile_card)} data-my-profile={profile?.profile_card ?? ""}>
          {!profile?.profile_card && <PitchLines className="text-white/[0.06]" />}
          <div className="relative grid gap-6 md:grid-cols-[1fr_20rem] md:items-end md:gap-10">
            <div className="flex min-w-0 items-center gap-4 sm:gap-6">
              <Character name={nickname} look={profile?.avatar} view="body" className={`${bodyPanel} h-44 sm:h-52`} />
              <div className="min-w-0">
                <div className="mb-3"><UserAvatar name={nickname} avatar={profile?.avatar} border={profile?.avatar_border_color} size={48} /></div>
                <h1 className="text-2xl font-black leading-tight text-white wrap-break-word sm:text-4xl"><MemberName name={nickname} look={profile?.name_style} onDark /></h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {collected !== null && <RankLabel points={collected} isKo={isKo} className="text-white/90" />}
                  <TeamTag team={teamTag(profile?.favorite_team)} isKo={isKo} />
                  <TitleBadge title={profile?.title_badge} isKo={isKo} />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                  <a href={`/${loc}/shop`} className="tap rounded text-sm font-semibold text-emerald-300 hover:text-emerald-200">{isKo ? "캐릭터 꾸미기" : "Dress up"}</a>
                  <a href={`/${loc}/settings`} className="tap rounded text-sm font-semibold text-emerald-300 hover:text-emerald-200">{isKo ? "프로필 수정" : "Edit profile"}</a>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-white/70">{isKo ? "보유 포인트" : "Points"}</span>
                <span className="font-score text-5xl font-bold leading-none tabular-nums text-white" data-my-points={points ?? ""}>{points === null ? "—" : points.toLocaleString()}</span>
              </div>
              {collected !== null && (
                <>
                  <div role="progressbar" aria-label={isKo ? "다음 등급까지" : "Progress to next rank"} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}
                    className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full rounded-full bg-emerald-400" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-white/70">
                    {nextRank
                      ? (isKo ? `지금까지 ${collected.toLocaleString()}포인트를 모았습니다. ${nextRank.label.ko}까지 ${(nextRank.min - collected).toLocaleString()}포인트` : `${collected.toLocaleString()} points collected so far, ${(nextRank.min - collected).toLocaleString()} more to ${nextRank.label.en}`)
                      : (isKo ? "가장 높은 등급입니다" : "You have the highest rank")}
                  </p>
                </>
              )}
            </div>
          </div>

          <dl className="relative mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-white/10 pt-5 sm:grid-cols-4">
            {statList.map((s) => (
              <div key={s.label}>
                <dt className="text-xs text-white/60">{s.label}</dt>
                <dd className="mt-1 font-score text-2xl font-bold leading-none tabular-nums text-white">{s.value?.toLocaleString() ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <LinkTabs label={isKo ? "마이페이지 메뉴" : "My page sections"} items={[
          { href: `/${loc}/mypage`, label: isKo ? "개요" : "Overview", active: !isActivity },
          { href: `/${loc}/mypage?tab=activity`, label: isKo ? "내 활동" : "Activity", active: isActivity },
        ]} />

        {isActivity ? (
          <div className="grid gap-8 lg:grid-cols-2">
            <section aria-labelledby="my-posts" className="min-w-0">
              <SectionTitle id="my-posts">{isKo ? "최근 게시글" : "Recent posts"}</SectionTitle>
              <ListCard items={myPosts} isKo={isKo} empty={isKo ? "아직 쓴 글이 없습니다." : "You have not posted yet."}>{(p) => <PostRow p={p} loc={loc} />}</ListCard>
            </section>
            <section aria-labelledby="my-comments" className="min-w-0">
              <SectionTitle id="my-comments">{isKo ? "최근 댓글" : "Recent comments"}</SectionTitle>
              <ListCard items={okOrNull(myCommentsR)} isKo={isKo} empty={isKo ? "아직 쓴 댓글이 없습니다." : "You have not commented yet."}>
                {(c) => (
                  <a href={`/${loc}/community/post/${c.postId}`} className={rowLink}>
                    <span className="block truncate text-[15px] text-gray-900">{c.excerpt}</span>
                    <span className="mt-1 flex items-center gap-3 text-xs text-gray-500">
                      <span className="shrink-0 tabular-nums">{c.date}</span>
                      <span className="truncate">{c.postTitle}</span>
                    </span>
                  </a>
                )}
              </ListCard>
            </section>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-8 lg:col-span-2">
              <AttendanceWidget
                showStats={false}
                totalDays={null}
                currentStreak={checkInStatus ? checkInStatus.streak : null}
                totalPoints={points ?? 0}
                rankLabel={rank ? rank.label[loc] : ""}
                rankColor={rank?.color ?? ""}
                hasCheckedInToday={checkInStatus ? checkInStatus.checkedInToday : null}
                progressToNextRank={progress}
                locale={loc}
                checkInPaused={ATTENDANCE_CHECKIN_PAUSED}
                resumeNotice={ATTENDANCE_RESUME_NOTICE}
              />

              <section aria-labelledby="my-recent">
                <SectionTitle id="my-recent" action={<a href={`/${loc}/mypage?tab=activity`} className={moreLink}>{isKo ? "전체 보기" : "View all"}<ChevronRightIcon /></a>}>{isKo ? "최근 게시글" : "Recent posts"}</SectionTitle>
                <ListCard items={myPosts && myPosts.slice(0, 3)} isKo={isKo} empty={isKo ? "아직 쓴 글이 없습니다." : "You have not posted yet."}>{(p) => <PostRow p={p} loc={loc} />}</ListCard>
              </section>

              <section aria-labelledby="my-points">
                <SectionTitle id="my-points" action={<a href={`/${loc}/attendance`} className={moreLink}>{isKo ? "출석 페이지" : "Attendance"}<ChevronRightIcon /></a>}>{isKo ? "출석 포인트 내역" : "Check-in points"}</SectionTitle>
                <ListCard items={okOrNull(pointsHistoryR)} isKo={isKo} empty={isKo ? "아직 출석 기록이 없습니다." : "No check-ins yet."}>
                  {(h) => (
                    <div className="flex items-center justify-between px-4 py-3 text-sm sm:px-5">
                      <span className="tabular-nums text-gray-700">{h.date}</span>
                      <span className="font-bold tabular-nums text-emerald-700">+{h.points}</span>
                    </div>
                  )}
                </ListCard>
              </section>
            </div>

            <div className="flex min-w-0 flex-col gap-8">
              <a href={`/${loc}/shop`} className={`card flex items-center gap-3 px-4 py-4 transition-colors hover:bg-gray-50 sm:px-5 ${focusRing}`}>
                <CoinIcon className="h-9 w-9 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-gray-900">{isKo ? "포인트 상점" : "Point Shop"}</span>
                  <span className="mt-0.5 block text-xs text-gray-500">{isKo ? "캐릭터, 프레임, 카드, 칭호로 꾸미기" : "Character, frames, cards and titles"}</span>
                </span>
                <ChevronRightIcon className="h-4 w-4 text-gray-400" />
              </a>

              <section aria-labelledby="my-account">
                <SectionTitle id="my-account" action={<a href={`/${loc}/settings`} className={moreLink}>{isKo ? "설정" : "Settings"}<ChevronRightIcon /></a>}>{isKo ? "계정" : "Account"}</SectionTitle>
                <dl className="card divide-y divide-gray-100 px-4 sm:px-5">
                  {[
                    { label: isKo ? "이메일" : "Email", value: supabaseUser.email ?? "—" },
                    { label: isKo ? "가입일" : "Joined", value: joined },
                    {
                      label: isKo ? "관심 리그" : "Favourite league",
                      value: favLeague
                        ? <a href={`/${loc}/league/${favLeague.slug}`} className="tap text-emerald-700 hover:text-emerald-800">{isKo ? favLeague.nameKo : favLeague.name}</a>
                        : (isKo ? "없음" : "None"),
                    },
                    {
                      label: isKo ? "즐겨찾기" : "Favourites",
                      value: <a href={`/${loc}/favorites`} className="tap text-emerald-700 hover:text-emerald-800">{isKo ? "이 브라우저에 저장한 목록" : "Saved in this browser"}</a>,
                    },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-4 py-3.5 text-sm">
                      <dt className="shrink-0 text-gray-500">{row.label}</dt>
                      <dd className="min-w-0 truncate font-semibold text-gray-900">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <AdSidebar slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE ?? "1111111111"} />
            </div>
          </div>
        )}
      </PageContainer>
    </main>
  );
}

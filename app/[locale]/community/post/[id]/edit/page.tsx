import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { getServerUser, getServerProfile } from "@/lib/auth";
import { getServerRole, isAdmin as checkIsAdmin } from "@/lib/admin/roles";
import { getEditablePost } from "@/lib/community/actions";
import { PageContainer, PageHeader, StateBox, btnPrimary } from "@/components/ui/kv";
import WritePostForm from "@/components/community/WritePostForm";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const isKo = locale === "ko";
  return {
    title: isKo ? "게시글 수정" : "Edit Post",
    robots: { index: false, follow: false },
  };
}

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc  = locale as Locale;
  const isKo = loc === "ko";
  const postHref = `/${loc}/community/post/${id}`;

  const user = await getServerUser();
  const editable = user ? await getEditablePost(id) : null;
  if (editable?.error === "not_found") notFound();

  let form: ReactNode = null;
  if (user && editable?.post) {
    const [profileR, roleR] = await Promise.allSettled([getServerProfile(user.id), getServerRole()]);
    const profile = profileR.status === "fulfilled" ? profileR.value : null;
    const role    = roleR.status    === "fulfilled" ? roleR.value    : null;
    form = (
      <WritePostForm
        locale={loc}
        userNickname={profile?.nickname ?? user.email?.split("@")[0] ?? "fan"}
        userBorder={profile?.avatar_border_color} userAvatar={profile?.avatar}
        backHref={postHref}
        isAdmin={checkIsAdmin(role)}
        editPost={editable.post}
      />
    );
  }

  const gate = !user
    ? {
        title: isKo ? "로그인이 필요합니다" : "Sign in to edit this post",
        body: isKo ? "게시글을 수정하려면 작성한 계정으로 로그인하세요." : "Sign in with the account that wrote this post.",
        href: `/${loc}/auth/login`,
        cta: isKo ? "로그인" : "Sign In",
      }
    : !form
      ? {
          title: isKo ? "수정할 수 없는 게시글입니다" : "You can't edit this post",
          body: editable?.error === "forbidden"
            ? (isKo ? "작성자 본인만 게시글을 수정할 수 있습니다." : "Only the author can edit this post.")
            : (isKo ? "게시글을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." : "Couldn't load the post. Please try again in a moment."),
          href: postHref,
          cta: isKo ? "게시글로 돌아가기" : "Back to the post",
        }
      : null;

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <PageContainer>
        <PageHeader title={isKo ? "게시글 수정" : "Edit post"} back={{ href: postHref, label: isKo ? "게시글로" : "Back to the post" }} />
        {gate ? (
          <div className="mx-auto max-w-md">
            <StateBox kind={user ? "forbidden" : "login"} title={gate.title}
              action={<a href={gate.href} className={btnPrimary}>{gate.cta}</a>}>
              {gate.body}
            </StateBox>
          </div>
        ) : (
          form
        )}
      </PageContainer>
    </main>
  );
}

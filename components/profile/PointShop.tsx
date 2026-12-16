"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NAV_USER_REFRESH_EVENT } from "@/components/layout/Navbar";
import { CoinIcon } from "@/components/ui/icons";
import { PitchLines } from "@/components/ui/PitchLines";
import { Character, bodyPanel } from "@/components/ui/Character";
import { MemberName, UserAvatar, TitleBadge } from "@/components/ui/UserAvatar";
import { SectionTitle, StateBox, btnPrimary, btnSecondary, focusRing } from "@/components/ui/kv";
import { AVATAR_KINDS, COSMETICS, FRAMES, NAMES, REMOVE_IDS, TITLES, cardStyle, characterOf, type AvatarKind, type AvatarLook, type CosmeticKind } from "@/lib/cosmetics";

type Look = Partial<Record<CosmeticKind, string | null>>;

// Names and looks come from lib/cosmetics.ts; prices, availability and ownership from GET /api/profile/shop.
interface CatalogItem {
  id: string;
  type: CosmeticKind;
  value: string;
  price: number;
}

interface Catalog {
  items: CatalogItem[];
  owned: string[];
  salesEnabled: boolean;
}

interface PointShopProps {
  locale: "ko" | "en";
  nickname: string;
}

const labels = {
  en: {
    buy: "Buy",
    equip: "Use",
    active: "In use",
    free: "Free",
    short: (n: number) => `${n.toLocaleString()} more needed`,
    working: "Processing…",
    loading: "Loading the shop…",
    loadError: "Couldn't load the shop.",
    retry: "Try again",
    purchased: "Bought and applied.",
    equipped: "Applied.",
    removed: "Taken off.",
    pausedMsg: "New purchases are temporarily paused. You can still use items you own.",
    insufficientMsg: "Not enough points for this item.",
    notOwnedMsg: "You don't own this item yet.",
    signInMsg: "Please sign in again.",
    errorMsg: "Something went wrong. Please try again.",
    legacyHint: "Not in your purchases — after switching, it has to be bought to use again.",
    yourPoints: "Your Points",
    picks: "Picks",
    mine: "My items",
    mineEmpty: "You have no items yet. Check in every day and pick your first one.",
    all: (n: number) => `See all ${n}`,
    moving: "Animated",
    kinds: {
      kit: { name: "Kits", where: "Shirt, shorts and socks. Four plain ones are free" },
      hair: { name: "Hair", where: "Four styles are free" },
      haircolor: { name: "Hair colour", where: "Goes with every hair style" },
      face: { name: "Face", where: "Four faces are free" },
      boots: { name: "Boots", where: "Shown with the whole body" },
      prop: { name: "Extras", where: "One at a time" },
      skin: { name: "Skin tone", where: "Always free" },
      border: { name: "Frames", where: "Around your picture, everywhere on KickVista" },
      card: { name: "Profile cards", where: "Behind your name on your posts and on My Page" },
      name: { name: "Nickname colours", where: "On your posts and comments" },
      badge: { name: "Titles", where: "Next to your nickname" },
    },
    previewTitle: "How others see you",
    previewText: "Press an item to try it on. Posts and comments show the face; your whole character is here and on My Page.",
    previewSample: "That second goal was all about the run off the ball.",
    tryOn: (n: string) => `Try on ${n}`,
    confirmBuy: (n: string, p: number) => `Buy ${n} for ${p.toLocaleString()} points?\nPoints are not refunded.`,
    remove: "Take off",
  },
  ko: {
    buy: "구매",
    equip: "사용하기",
    active: "사용 중",
    free: "무료",
    short: (n: number) => `${n.toLocaleString()}P 더 필요`,
    working: "처리 중…",
    loading: "상점 정보를 불러오는 중…",
    loadError: "상점 정보를 불러오지 못했습니다.",
    retry: "다시 시도",
    purchased: "구매하고 바로 적용했습니다.",
    equipped: "적용했습니다.",
    removed: "적용을 해제했습니다.",
    pausedMsg: "신규 구매가 일시 중지되었습니다. 가지고 있는 아이템은 계속 사용할 수 있습니다.",
    insufficientMsg: "포인트가 부족합니다.",
    notOwnedMsg: "아직 보유하지 않은 아이템입니다.",
    signInMsg: "다시 로그인해 주세요.",
    errorMsg: "처리하지 못했습니다. 다시 시도해 주세요.",
    legacyHint: "구매 기록이 없는 아이템이에요. 다른 아이템으로 바꾸면 다시 쓰려면 구매가 필요합니다.",
    yourPoints: "내 포인트",
    picks: "추천",
    mine: "내 아이템",
    mineEmpty: "아직 가진 아이템이 없습니다. 매일 출석하고 첫 아이템을 골라 보세요.",
    all: (n: number) => `${n}개 모두 보기`,
    moving: "움직임",
    kinds: {
      kit: { name: "유니폼", where: "기본 네 가지는 무료입니다. 하의와 양말도 함께 바뀝니다" },
      hair: { name: "머리 모양", where: "네 가지는 무료입니다" },
      haircolor: { name: "머리색", where: "모든 머리 모양에 어울립니다" },
      face: { name: "얼굴", where: "네 가지는 무료입니다" },
      boots: { name: "축구화", where: "전신이 보이는 화면에 표시됩니다" },
      prop: { name: "소품", where: "한 번에 하나씩 쓸 수 있습니다" },
      skin: { name: "피부색", where: "언제나 무료입니다" },
      border: { name: "프로필 프레임", where: "KickVista 어디서나 프로필 둘레에 표시됩니다" },
      card: { name: "프로필 카드", where: "내가 쓴 글과 마이페이지의 배경이 됩니다" },
      name: { name: "닉네임 색", where: "내가 쓴 글과 댓글에 표시됩니다" },
      badge: { name: "칭호", where: "닉네임 옆에 표시됩니다" },
    },
    previewTitle: "다른 사람에게 보이는 내 모습",
    previewText: "아이템을 누르면 미리 입어볼 수 있습니다. 글과 댓글에는 얼굴이, 여기와 마이페이지에는 전신이 보입니다.",
    previewSample: "두 번째 골은 공 없는 움직임이 만든 골이었어요.",
    tryOn: (n: string) => `${n} 입어보기`,
    confirmBuy: (n: string, p: number) => `${n} 아이템을 ${p.toLocaleString()}포인트로 구매할까요?\n사용한 포인트는 돌려받을 수 없습니다.`,
    remove: "적용 해제",
  },
};

const KINDS: CosmeticKind[] = [...AVATAR_KINDS, "border", "card", "name", "badge"];
const isPart = (kind: CosmeticKind): kind is AvatarKind => (AVATAR_KINDS as readonly string[]).includes(kind);
/** Props that are not on the head need the whole body to be seen. */
const BODY_PROPS = ["ball", "armband", "trophy"];
const moves = (kind: CosmeticKind, value: string) => !!(kind === "border" ? FRAMES[value]?.spin : kind === "name" && NAMES[value]?.move);

type Message = { text: string; ok: boolean };

export default function PointShop({ locale, nickname }: PointShopProps) {
  const t = labels[locale];
  const isKo = locale === "ko";

  const [points, setPoints] = useState<number | null>(null);
  const [equipped, setEquipped] = useState<Look>({});
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  // Tried on in the preview only (nothing is bought or saved); undefined = what is really in use.
  const [tryOn, setTryOn] = useState<Look>({});
  const [view, setView] = useState<CosmeticKind | "picks" | "mine">("picks");
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false); // blocks a second click before the re-render
  const [message, setMessage] = useState<Message | null>(null);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      const res = await fetch("/api/profile/shop", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      setCatalog({ items: data.items, owned: data.owned, salesEnabled: data.salesEnabled === true });
      setPoints(data.totalPoints);
      setEquipped(data.equipped);
      setLoadState("ready");
    } catch {
      setLoadState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(itemId: string, action: "buy" | "equip", confirmText?: string) {
    if (busyRef.current) return;
    if (confirmText && !window.confirm(confirmText)) return;
    busyRef.current = true;
    setBusy(itemId);
    setMessage(null);
    try {
      const res = await fetch("/api/profile/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPoints(data.newPoints as number);
        setEquipped((prev) => ({ ...prev, [data.item.type as CosmeticKind]: data.item.value as string | null }));
        if (action === "buy") {
          setCatalog((prev) => (prev && !prev.owned.includes(itemId) ? { ...prev, owned: [...prev.owned, itemId] } : prev));
        }
        setTryOn({});
        window.dispatchEvent(new Event(NAV_USER_REFRESH_EVENT)); // header points and avatar
        setMessage({ text: data.item.value === null ? t.removed : action === "buy" ? t.purchased : t.equipped, ok: true });
        return;
      }
      if (res.status === 503 && data.code === "shop_paused") {
        setCatalog((prev) => (prev ? { ...prev, salesEnabled: false } : prev));
        setMessage({ text: t.pausedMsg, ok: false });
      } else if (res.status === 400 && data.error === "Insufficient points") {
        setMessage({ text: t.insufficientMsg, ok: false });
        void load();
      } else if (res.status === 400 && data.code === "not_owned") {
        setMessage({ text: t.notOwnedMsg, ok: false });
        void load();
      } else if (res.status === 401) {
        setMessage({ text: t.signInMsg, ok: false });
      } else {
        setMessage({ text: t.errorMsg, ok: false });
      }
    } catch {
      setMessage({ text: t.errorMsg, ok: false });
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  const byId = new Map((catalog?.items ?? []).map((i) => [i.id, i]));
  // Catalogue order (cheapest first), only items this app can draw.
  const shown = (catalog?.items ?? []).flatMap((c) => COSMETICS.filter((i) => i.id === c.id));
  // Bought, or in use. Free parts nobody picked are not listed as "mine".
  const isMine = (id: string) => catalog!.owned.includes(id) || equipped[byId.get(id)!.type] === byId.get(id)!.value;
  // A member who never chose a kit or hair wears the free default, so that one shows as in use.
  const inUse: Look = { ...equipped, ...characterOf(nickname, equipped as AvatarLook) };
  const look = { ...inUse, ...Object.fromEntries(Object.entries(tryOn).filter(([, v]) => v !== undefined)) } as Look;
  const plate = cardStyle(look.card);

  function preview(kind: CosmeticKind, value: string) {
    if (isPart(kind)) {
      const view = kind === "kit" || kind === "boots" ? kind : kind === "prop" && BODY_PROPS.includes(value) ? "body" : "face";
      return <Character name={nickname} look={{ ...look, ...(view === "face" && { prop: null }), [kind]: value }} view={view} className={view === "boots" ? "h-20" : "h-full py-2"} />;
    }
    if (kind === "border") return <UserAvatar name={nickname} avatar={look} border={value} size={60} />;
    if (kind === "badge") return <span className="scale-150"><TitleBadge title={value} isKo={isKo} /></span>;
    if (kind === "name") return <span className="max-w-full truncate px-3 text-xl font-extrabold tracking-tight"><MemberName name={nickname} look={value} /></span>;
    return (
      <span className="flex max-w-full items-center gap-2 px-3 text-sm font-bold text-white">
        <UserAvatar name={nickname} avatar={look} border={look.border} size={28} />
        <span className="truncate">{nickname}</span>
      </span>
    );
  }

  function renderItem(item: (typeof COSMETICS)[number]) {
    const c = byId.get(item.id)!;
    const name = isKo ? item.ko : item.en;
    const isEquipped = inUse[c.type] === c.value;
    const isOwned = c.price === 0 || catalog!.owned.includes(item.id);
    const missing = c.price - (points ?? 0);
    const isBusy = busy === item.id;
    const isTried = look[c.type] === c.value;

    let label: string | null;
    let action: "buy" | "equip" | null = null;
    if (isEquipped) label = t.active;
    else if (isOwned) { label = t.equip; action = "equip"; }
    else if (!catalog!.salesEnabled) label = null; // said once above the list
    else if (missing > 0) label = t.short(missing);
    else { label = t.buy; action = "buy"; }

    return (
      <li key={item.id} data-shop-item={item.id} className={`card flex min-w-0 flex-col overflow-hidden ${isTried ? "ring-2 ring-emerald-600" : ""}`}>
        <button
          type="button"
          aria-pressed={isTried}
          aria-label={t.tryOn(`${t.kinds[c.type].name} ${name}`)}
          onClick={() => setTryOn((p) => ({ ...p, [c.type]: p[c.type] === c.value ? undefined : c.value }))}
          style={c.type === "card" ? cardStyle(c.value) : undefined}
          className={`relative flex h-28 items-center justify-center overflow-hidden rounded-t-2xl transition-colors ${c.type === "border" || isPart(c.type) ? "bg-gray-100 hover:bg-gray-200/70" : "border-b border-gray-100 bg-white hover:bg-gray-50"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600`}
        >
          {preview(c.type, c.value)}
          {moves(c.type, c.value) && <span className="absolute right-2 top-2 rounded-md bg-white px-1.5 py-1 text-[11px] font-semibold leading-none text-gray-600">{t.moving}</span>}
        </button>
        <div className="flex flex-1 flex-col gap-3 p-3.5">
          <div>
            <h3 className="text-sm font-bold text-gray-900">{name}</h3>
            <p className="mt-1 flex items-center gap-1 text-sm font-semibold tabular-nums text-gray-700">{c.price === 0 ? t.free : <><CoinIcon />{c.price.toLocaleString()}</>}</p>
            {isEquipped && !isOwned && <p className="mt-1.5 text-xs leading-relaxed text-gray-500">{t.legacyHint}</p>}
          </div>
          {label !== null && (
            <button
              type="button"
              onClick={action ? () => submit(item.id, action, action === "buy" ? t.confirmBuy(name, c.price) : undefined) : undefined}
              disabled={action === null || busy !== null}
              aria-busy={isBusy || undefined}
              className={`mt-auto w-full ${action ? btnPrimary : `rounded-lg px-2 py-2 text-sm font-semibold ${isEquipped ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}`}
            >
              {isBusy ? t.working : label}
            </button>
          )}
        </div>
      </li>
    );
  }

  const chips: { key: typeof view; label: string }[] = [
    { key: "picks", label: t.picks },
    ...KINDS.filter((k) => shown.some((i) => i.kind === k)).map((k) => ({ key: k, label: t.kinds[k].name })),
    { key: "mine", label: t.mine },
  ];
  const sections = KINDS.map((kind) => {
    const all = shown.filter((i) => i.kind === kind);
    const items = view === "picks" ? (all.length > 4 ? all.filter((i) => i.pick) : all) : view === "mine" ? all.filter((i) => isMine(i.id)) : view === kind ? all : [];
    return { kind, total: all.length, items };
  }).filter((g) => g.items.length > 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-8">
      {/* What is being sold is how you look to others. Phones: the card stays in view while the list scrolls. */}
      <section aria-label={t.previewTitle} data-shop-preview={KINDS.map((k) => look[k] ?? "").join("|")} className="contents lg:sticky lg:top-24 lg:flex lg:flex-col lg:gap-4">
        <p className="flex items-center justify-between gap-3 lg:order-last">
          <span className="text-sm font-semibold text-gray-600">{t.yourPoints}</span>
          <span data-shop-points={points ?? ""} className="flex items-center gap-1.5 font-score text-3xl font-bold leading-none tabular-nums text-gray-900"><CoinIcon className="h-5 w-5" />{points === null ? "—" : points.toLocaleString()}</span>
        </p>
        <div className="sticky top-[72px] z-10 lg:static">
        <div className="scoreboard rounded-2xl px-4 py-4 lg:rounded-3xl lg:px-6 lg:py-7" style={plate}>
          {!plate && <PitchLines className="text-white/[0.06]" />}
          <div className="relative flex items-center gap-4 lg:flex-col lg:text-center">
            <Character name={nickname} look={look} view="body" className={`${bodyPanel} h-36 lg:h-72`} />
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 lg:justify-center">
              <UserAvatar name={nickname} avatar={look} border={look.border} size={40} />
              <span className="max-w-full truncate text-xl font-extrabold tracking-tight lg:text-2xl"><MemberName name={nickname} look={look.name} onDark /></span>
              <TitleBadge title={look.badge} isKo={isKo} />
            </div>
          </div>
        </div>
        </div>
        <div className="card hidden gap-3 p-4 lg:flex">
          <UserAvatar name={nickname} avatar={look} border={look.border} size={36} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="max-w-full truncate text-sm font-bold text-gray-900"><MemberName name={nickname} look={look.name} /></span>
              <TitleBadge title={look.badge} isKo={isKo} />
            </div>
            <p className="mt-1 text-sm leading-relaxed text-gray-700">{t.previewSample}</p>
          </div>
        </div>
        <p className="text-xs text-gray-500">{t.previewText}</p>
      </section>

      <div className="flex min-w-0 flex-col gap-6">
        {loadState === "ready" && catalog && !catalog.salesEnabled && (
          <p role="status" className="card px-4 py-3.5 text-sm leading-relaxed text-gray-700">{t.pausedMsg}</p>
        )}
        {message && (
          <p role={message.ok ? "status" : "alert"} className={`rounded-2xl px-4 py-3.5 text-sm font-semibold ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{message.text}</p>
        )}
        {loadState === "loading" && !catalog && <p role="status" className="card px-4 py-10 text-center text-sm text-gray-500">{t.loading}</p>}
        {loadState === "error" && (
          <StateBox kind="error" title={t.loadError} action={<button type="button" onClick={() => void load()} className={btnSecondary}>{t.retry}</button>} />
        )}

        {catalog && loadState !== "error" && (
          <>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0" style={{ scrollbarWidth: "none" }}>
              {chips.map((c) => (
                <button key={c.key} type="button" aria-pressed={view === c.key} onClick={() => setView(c.key)} data-shop-view={c.key}
                  className={`tap shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${focusRing} ${
                    view === c.key ? "bg-brand-navy text-white" : "bg-white text-gray-600 ring-1 ring-inset ring-gray-200 hover:text-gray-900 hover:ring-gray-300"}`}>{c.label}</button>
              ))}
            </div>
            {view === "mine" && sections.length === 0 && <StateBox kind="empty" title={t.mineEmpty} />}
            {sections.map(({ kind, total, items }) => {
              const removeId = REMOVE_IDS[kind];
              const wearing = removeId && !!equipped[kind] && (kind !== "badge" || equipped.badge! in TITLES);
              return (
                <section key={kind} aria-labelledby={`shop-${kind}`}>
                  <SectionTitle id={`shop-${kind}`} action={
                    view === "picks" && items.length < total ? (
                      <button type="button" onClick={() => setView(kind)} className={`tap shrink-0 rounded text-xs font-semibold text-emerald-700 hover:text-emerald-800 ${focusRing}`}>{t.all(total)}</button>
                    ) : view !== "picks" && wearing && (
                      // Free, also while sales are paused
                      <button type="button" onClick={() => submit(removeId!, "equip")} disabled={busy !== null} className={`tap shrink-0 rounded text-xs font-semibold text-gray-600 hover:text-gray-900 disabled:cursor-not-allowed ${focusRing}`}>
                        {busy === removeId ? t.working : t.remove}
                      </button>
                    )
                  }>{t.kinds[kind].name}</SectionTitle>
                  <p className="-mt-2 mb-3 text-[13px] text-gray-500">{t.kinds[kind].where}</p>
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{items.map(renderItem)}</ul>
                </section>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

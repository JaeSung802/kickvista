import { Fragment } from "react";

// http(s) addresses only; trailing punctuation stays text ("…/match/1557517)." links the address, not the ")").
const URL_RE = /https?:\/\/[^\s<>"]+[^\s<>".,!?)\]}'’”:;]/g;
const OWN_HOST = /^https?:\/\/(www\.)?kickvista\.com(\/|$)/i;

/** Post text with its web addresses clickable: our own pages open in place, outside ones in a new tab and unendorsed (nofollow ugc). */
export function LinkifiedText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0];
    const at = m.index ?? 0;
    if (at > last) parts.push(<Fragment key={`t${at}`}>{text.slice(last, at)}</Fragment>);
    const own = OWN_HOST.test(url);
    parts.push(
      <a key={`a${at}`} href={url} className="break-all text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
        {...(own ? {} : { target: "_blank", rel: "nofollow ugc noopener noreferrer" })}>
        {url}
      </a>,
    );
    last = at + url.length;
  }
  if (last < text.length) parts.push(<Fragment key="end">{text.slice(last)}</Fragment>);
  return <>{parts}</>;
}

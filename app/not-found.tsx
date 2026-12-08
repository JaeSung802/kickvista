// 404 outside /ko and /en (e.g. /nope). No header here (the locale layout is not involved), so links lead back in.
import NotFoundView from "@/components/common/NotFoundView";

export default function RootNotFound() {
  return <NotFoundView />;
}

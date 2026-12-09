// 404 inside /ko or /en (unknown path or notFound() without a closer boundary). Both languages: no params here.
import NotFoundView from "@/components/common/NotFoundView";

export default function LocaleNotFound() {
  return <NotFoundView />;
}

import { ChevronRightIcon } from "@/components/ui/icons";

export function SectionHeader({
  title,
  href,
  linkLabel,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-[17px] font-bold tracking-tight text-gray-900">{title}</h2>
      {href && linkLabel && (
        <a href={href} className="tap flex items-center gap-0.5 text-[13px] font-medium text-gray-500 hover:text-gray-900 transition-colors">
          {linkLabel}
          <ChevronRightIcon />
        </a>
      )}
    </div>
  );
}

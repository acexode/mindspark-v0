import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="tch-back no-print">
      <CaretLeft size={14} weight="bold" aria-hidden /> {children}
    </Link>
  );
}

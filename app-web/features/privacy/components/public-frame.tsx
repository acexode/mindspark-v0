import Link from "next/link";
import { LogoMark } from "@/components/layout/logo-mark";

interface Props {
  /** Where the logo goes: the student's app when they have one, otherwise the sign-up page. */
  homeHref: string;
  /** A small link or button on the right of the top bar. */
  action?: React.ReactNode;
  children: React.ReactNode;
}

/** The calm frame for pages outside the app shell: the privacy notice, the agreement step, the goodbye page. */
export function PublicFrame({ homeHref, action, children }: Props) {
  return (
    <div className="pv-frame">
      <header className="pv-top">
        <Link href={homeHref} className="logo pv-top__brand">
          <span className="logo__mark">
            <LogoMark />
          </span>
          <span className="logo__wordmark">Mindspark</span>
        </Link>
        {action}
      </header>
      <main id="main" className="pv-main">
        {children}
      </main>
    </div>
  );
}

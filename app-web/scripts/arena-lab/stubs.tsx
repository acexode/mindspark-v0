import type { AnchorHTMLAttributes } from "react";

/** Stand-ins for the two pieces of Next the live Arena's screens use. */
export default function Link(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} />;
}
export const useRouter = () => ({ push: (to: string) => console.info("push", to), replace: (to: string) => console.info("replace", to) });

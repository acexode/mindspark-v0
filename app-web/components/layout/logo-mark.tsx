import { Sparkle } from "@phosphor-icons/react/dist/ssr";

export function LogoMark({ size = 20 }: { size?: number }) {
  return <Sparkle size={size} weight="fill" aria-hidden />;
}

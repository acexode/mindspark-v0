"use client";

import { useState } from "react";
import { ImageBroken } from "@phosphor-icons/react";

/**
 * A picture that says what it shows when it can't be fetched (no connection, or it was never saved on this device). Our
 * alternative texts are written as full descriptions, so a student can usually carry on without the picture.
 */
export function Picture({ src, alt, className, decoding }: { src: string; alt: string; className?: string; decoding?: "async" }) {
  const [missing, setMissing] = useState<string | null>(null);
  if (missing === src)
    return (
      <span className="pic-missing">
        <ImageBroken size={22} weight="duotone" aria-hidden />
        <span>
          <strong>This picture needs a connection</strong>
          {alt && <span>It shows: {alt}</span>}
        </span>
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element -- static files of our own, sized by CSS or their own viewBox
  return <img className={className} src={src} alt={alt} loading="lazy" decoding={decoding} onError={() => setMissing(src)} />;
}

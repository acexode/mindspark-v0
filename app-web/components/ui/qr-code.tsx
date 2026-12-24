import { memo } from "react";
import { qrCode, qrPath } from "@/lib/domain/qr/code";

/** The clear border the standard asks for: a reader needs it to see where the code ends. */
const QUIET = 4;

/**
 * A QR code, drawn by us from the text. Always dark on light, whatever the theme: many phones cannot read the other way
 * round. Its size is up to the class that holds it. Nothing when the text is too long.
 */
export const QrCode = memo(function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const code = qrCode(text);
  if (!code) return null;
  const size = code.length + QUIET * 2;
  return (
    <svg className={className ? `qr ${className}` : "qr"} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} data-text={text}>
      <rect className="qr__ground" width={size} height={size} rx={1.5} />
      <path className="qr__dark" d={qrPath(code, QUIET)} />
    </svg>
  );
});

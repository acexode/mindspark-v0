import { chromium } from "@playwright/test";

/**
 * Pictures that look like a phone photo of a worksheet: paper on a desk, a slight tilt, a shadow across it, soft
 * focus and grain. Drawn in a browser from the case's own HTML, so what the sheet says is known exactly.
 */
export interface PhotoCase {
  id: string;
  trap?: boolean;
  /** "print" is a typed sheet; "ink" and "pen" are two handwriting fonts. */
  look: "print" | "ink" | "pen";
  tilt: number;
  shade: number;
  blur: number;
  html: string;
  /** For each question in order, the pieces its text must have. "a|b" accepts either. */
  want: string[][];
  labels?: string[];
}

const FONTS = { print: "21px Cambria, 'Times New Roman', serif", ink: "28px 'Ink Free', cursive", pen: "24px 'Segoe Print', 'Comic Sans MS', cursive" };

const fractions = (html: string) => html.replace(/\{([^{}]+)\/([^{}/]+)\}/g, "<span class=f><span>$1</span><span>$2</span></span>");

function page(photo: PhotoCase): string {
  const ink = photo.look === "print" ? "#1c1c1c" : "#1d2f73";
  return `<!doctype html><meta charset=utf-8><style>
body{margin:0;width:1000px;background:#6d5a45;padding:40px;box-sizing:border-box}
.sheet{background:${photo.look === "print" ? "#efece4" : "repeating-linear-gradient(#f3f0e6 0 41px,#b9c6da 41px 42px)"};color:${ink};font:${FONTS[photo.look]};line-height:42px;padding:46px 60px;transform:rotate(${photo.tilt}deg);filter:blur(${photo.blur}px);box-shadow:0 10px 30px #0008}
p,h3{margin:0 0 16px}li{margin-bottom:16px}.i{font-style:italic}.ans{color:#7a2b2b;margin-left:40px}
sup,sub{font-size:.65em;line-height:0}.f{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;line-height:1.05;margin:0 4px;font-size:.85em}.f span:first-child{border-bottom:2px solid;padding:0 4px 2px}
.dark{position:fixed;inset:0;background:linear-gradient(115deg,transparent 35%,rgba(0,0,0,${photo.shade}) 75%),radial-gradient(circle at 25% 20%,rgba(255,244,214,.25),transparent 60%)}
.grain{position:fixed;inset:0;width:100%;height:100%;opacity:.16}</style>
<div class=sheet>${fractions(photo.html)}</div><svg class=grain><filter id=n><feTurbulence baseFrequency=.8 numOctaves=2 /></filter><rect width=100% height=100% filter=url(#n) /></svg><div class=dark></div>`;
}

export async function takePhotos(photos: readonly PhotoCase[]): Promise<Map<string, Uint8Array>> {
  const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });
  const out = new Map<string, Uint8Array>();
  try {
    const tab = await browser.newPage({ viewport: { width: 1000, height: 1100 }, deviceScaleFactor: 1.3 });
    for (const photo of photos) {
      await tab.setContent(page(photo));
      out.set(photo.id, await tab.screenshot({ type: "jpeg", quality: 62 }));
    }
  } finally {
    await browser.close();
  }
  return out;
}

const wrap = (part: string) => (/[+\-*/=]/.test(part.replace(/^-/, "")) ? `(${part})` : part);

/** A question's text as bare characters, so LaTeX, unicode and plain typing compare equal. */
export function bare(text: string): string {
  const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-" };
  let t = text
    .toLowerCase()
    .replace(/[−–—]/g, "-")
    .replace(/[⁰¹²³⁴-⁹⁺⁻]+/g, (m) => `^{${[...m].map((c) => SUP[c]).join("")}}`)
    .replace(/[₀-₉]+/g, (m) => `_{${[...m].map((c) => c.charCodeAt(0) - 0x2080).join("")}}`)
    .replace(/\\(?:left|right|displaystyle|quad|,|;|!)/g, "")
    .replace(/\\(?:text|mathrm|textbf|mathbf|ce|rm|overline)\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\(?:times|cdot)|×|·/g, "*")
    .replace(/\\pi|π/g, "pi")
    .replace(/√\s*\(([^()]*)\)/g, "sqrt{$1}")
    .replace(/√\s*([a-z0-9]+)/g, "sqrt{$1}")
    .replace(/\\sqrt/g, "sqrt")
    .replace(/\\%/g, "%")
    .replace(/\*\*|[$\s]/g, "");
  for (let i = 0; i < 6; i++) {
    t = t
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => `${wrap(a)}/${wrap(b)}`)
      .replace(/sqrt\{([^{}]*)\}/g, (_, a: string) => `sqrt${wrap(a)}`)
      .replace(/\^\{([^{}]*)\}/g, (_, a: string) => `^${wrap(a)}`)
      .replace(/_\{([^{}]*)\}/g, (_, a: string) => `_${a}`);
  }
  return t.replace(/[\\{}|]/g, "").replace(/\^\((\w)\)/g, "^$1");
}

export function has(text: string, wanted: string): boolean {
  return wanted.split("|").some((alt) => {
    if (text.includes(alt)) return true;
    try {
      return new RegExp(alt).test(text);
    } catch {
      return false;
    }
  });
}

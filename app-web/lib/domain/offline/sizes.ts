/** Sizes in words a student pays data by. A thousand bytes to the KB, as phone networks count. Pure. */

const KB = 1000;
const MB = 1000 * KB;
/** An ordinary photo from a phone's camera. */
const PHOTO = 3 * MB;

/** "11 KB", "750 KB", "1.2 MB". Never "0 KB". */
export function sizeText(bytes: number): string {
  const size = Math.max(0, bytes);
  if (size >= 9.95 * MB) return `${Math.round(size / MB)} MB`;
  if (size >= 0.995 * MB) return `${(size / MB).toFixed(1).replace(/\.0$/, "")} MB`;
  const kb = Math.max(1, Math.round(size / KB));
  return `${kb >= 100 ? Math.round(kb / 10) * 10 : kb} KB`;
}

/** What a download costs, beside something everyone has sent: "About 750 KB, less than one photo". */
export function dataCost(bytes: number): string {
  const photos = Math.round(bytes / PHOTO);
  const like = bytes < 0.75 * PHOTO ? "less than one photo" : photos <= 1 ? "about one photo" : `about ${photos} photos`;
  return `About ${sizeText(bytes)}, ${like}`;
}

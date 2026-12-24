/**
 * A password to be read out or written down once and changed at the first log-in: three short words and three digits,
 * "maize-river-lamp-482". No word that could embarrass a child, none that sounds like another.
 */
const WORDS = (
  "amber anchor apple arrow basket beacon bridge bucket button candle canoe carpet castle cherry circle cloud copper cotton " +
  "drum eagle ember falcon feather forest garden ginger guitar hammer harbour honey island jacket jungle kettle ladder lamp " +
  "lemon lion maize mango marble meadow mirror monkey needle ocean orange paddle palace parrot pencil pepper pillow planet " +
  "pocket pumpkin rabbit river rocket saddle silver spoon summer sunset table thunder tiger tomato tunnel turtle valley velvet " +
  "village violin wagon walnut window winter yellow zebra"
).split(" ");

export function newOneTimePassword(pick: (n: number) => number): string {
  const words: string[] = [];
  while (words.length < 3) {
    const word = WORDS[pick(WORDS.length)]!;
    if (!words.includes(word)) words.push(word);
  }
  return `${words.join("-")}-${String(pick(900) + 100)}`;
}

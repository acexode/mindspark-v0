/**
 * One-time passwords for printed slips: two short words and four figures, "mango-river-4729". A child can type one from
 * paper, and there are too many to guess at five tries every ten minutes (lib/domain/auth/lockout.ts). No figure looks like a letter.
 */
const WORDS = (
  "apple arrow baker basin beach berry birch blaze bloom board bonus brave bread brick bridge brook broom brush cabin camel candle canoe cargo carpet castle cedar chair chalk cherry circle " +
  "clay cliff clock cloud clover coast cocoa comet copper coral corner cotton cousin cradle crane crown cycle dance dawn desk diary dolphin donkey door dove drum eagle earth easel elbow engine " +
  "fabric falcon farm feather fern field finger flame flower flute forest fossil fresh friend frost fruit galaxy garden gate ginger giraffe globe gold grain grape grass gravel green guitar hammer harbour harvest " +
  "hazel heron hill honey horizon house island ivory jacket jewel jigsaw jungle kettle kite kitten ladder lagoon lake lamp lantern lemon lentil light lily lion lizard lunch magnet mango maple marble market meadow melon metal " +
  "mirror mountain museum music needle nest night north novel nutmeg oasis ocean olive onion orange orbit orchard otter owl paddle paint palace palm panda paper parade parrot pasta peach peanut pearl pebble pencil pepper piano picnic " +
  "pillow planet plum pocket pond poppy potato prize pumpkin puzzle quartz quill quilt rabbit radio rain raven reef ribbon rice river robin rocket roof rope rose ruby sail salad sand saddle school season seed shell shore silver sky smile snow " +
  "south spark spoon spring square stamp star stone storm straw stream sugar summer sun swan table tailor teapot tent thread tiger timber toast tomato torch tower town train tree tulip tunnel turtle umbrella valley velvet village violet violin wagon walnut water " +
  "wave wheat wheel whistle willow window winter wood wool yam yellow zebra"
).split(" ");
const FIGURES = "23456789";
export const WORD_COUNT = new Set(WORDS).size;

export function newSlipPassword(pick: (n: number) => number): string {
  const first = WORDS[pick(WORDS.length)]!;
  let second = first;
  while (second === first) second = WORDS[pick(WORDS.length)]!;
  return `${first}-${second}-${Array.from({ length: 4 }, () => FIGURES[pick(FIGURES.length)]!).join("")}`;
}

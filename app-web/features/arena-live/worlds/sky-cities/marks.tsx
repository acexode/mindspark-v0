/** Each city as a mark you could stamp on a crate, and the three posts. Drawn on a 32 by 32 square. */

const CITY_PATHS = [
  // Eko: towers over water.
  "M4 24V15h4v-4h4v13h1V7l5-3v20h1V11h3V8h1V3h1v5h1v3h2v13h2v2.2H3V24zM5 28h22v1.8H5z",
  // Nok: a head with three knots of hair, and eyes cut as triangles.
  "M9.2 5.2a2.1 2.1 0 1 1 3 2.2l1-.2a2.6 2.6 0 1 1 5.6 0l1 .2a2.1 2.1 0 1 1 3 2.2C24.4 12 25 14.600 24.600 17.400 24 22 21.400 25.400 19.600 26.400V30h-7.200v-3.600C10.600 25.400 8 22 7.400 17.400 7 14.600 7.600 12 9.200 9.600a2.100 2.100 0 0 1 0-4.400zM10.200 15l3 3.600 2-3.600zm6.600 0 2 3.600 3-3.600z",
  // Zazzau: the gate between its horned towers.
  "M3 29V11l2-5 2 5 1.500-3.700L10 11V8l2-5 2 5 2-5 2 5 2-5 2 5v3l1.500-3.700L25 11l2-5 2 5v18h-8.500v-7.500a4.500 5.500 0 0 0-9 0V29z",
  // Oyo: steep roofs over carved posts.
  "M15.200 2h1.600v2.200c.8 3.400 3.200 6 6 7.300h-3v3.200c1.900 2.200 4.700 3.900 8.200 4.800h-2.500V28H28v2H4v-2h2.500v-8.500H4c3.500-.9 6.300-2.600 8.200-4.800v-3.200h-3c2.800-1.300 5.200-3.900 6-7.300zM9.500 19.500V28h2v-8.500zm5.500 0V28h2v-8.500zm5.500 0V28h2v-8.500z",
];

export function CityMark({ team, size = 26 }: { team: number; size?: number }) {
  return (
    <svg className="sc-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path fillRule="evenodd" d={CITY_PATHS[team % 4]} />
    </svg>
  );
}

export function PostMark({ post, size = 26 }: { post: "beam" | "shield" | "mend"; size?: number }) {
  return (
    <svg className="sc-mark sc-mark--line" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      {post === "beam" && <path d="M4 28 27 5M19 4.500h8.500V13M4 19.500 10.500 13M12.500 28 19 21.500" />}
      {post === "shield" && <path d="M3.500 25a12.500 12.500 0 0 1 25 0M9 25a7 7 0 0 1 14 0M2 25h28M16 12.500V7M7 16 3.500 12M25 16l3.500-4" />}
      {post === "mend" && <path d="M16 3v7M16 22v7M3 16h7M22 16h7M7 7l4.500 4.500M20.500 20.500 25 25M25 7l-4.500 4.500M11.500 20.500 7 25" />}
    </svg>
  );
}

/** A crewmate's craft, as it is in the sky. */
export function CraftMark() {
  return (
    <svg className="sc-craft" width="13" height="13" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6 .8 10.600 11 6 8.600 1.400 11z" />
    </svg>
  );
}

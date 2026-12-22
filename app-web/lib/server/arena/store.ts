import type { ArenaMatch } from "@/lib/domain/arena/types";
import { createMockStore } from "@/lib/server/exams/mock-store";

/**
 * Arena matches, one per duel, run or weekly attempt: `.dev-data/arena-matches/` in file mode, `mock_sessions`
 * rows with `store = "arena-matches"` in database mode. The newest 20 are kept. Every change goes through
 * `updateMatchWith`, so two taps on an answer cannot both count. Erased with the other session stores.
 */
const store = createMockStore<ArenaMatch>("arena-matches");

export const {
  getMock: getMatch,
  activeMock: activeMatch,
  listMocks: listMatches,
  saveMock: saveMatch,
  updateMockWith: updateMatchWith,
  clearMocksFor: clearMatchesFor,
} = store;

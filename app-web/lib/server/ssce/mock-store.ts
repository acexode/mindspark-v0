import type { SsceMockKind } from "@/lib/domain/ssce/types";
import { createMockStore, type MockSessionOf } from "@/lib/server/exams/mock-store";

export { GRACE_MS } from "@/lib/server/exams/mock-store";

/** SSCE objective mock sessions, in .dev-data/ssce-mocks/. */
export type SsceMockSession = MockSessionOf<SsceMockKind>;

const store = createMockStore<SsceMockSession>("ssce-mocks");
export const { getMock: getSsceMock, activeMock: activeSsceMock, listMocks: listSsceMocks, saveMock: saveSsceMock, updateMock: updateSsceMock, updateMockWith: updateSsceMockWith, clearMocksFor: clearSsceMocksFor } = store;

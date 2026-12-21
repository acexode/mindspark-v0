import type { MockKind } from "@/lib/domain/utme/types";
import { createMockStore, type MockSessionOf } from "@/lib/server/exams/mock-store";

export { GRACE_MS, type MockSection } from "@/lib/server/exams/mock-store";

/** UTME mock sessions, in .dev-data/utme-mocks/. */
export type MockSession = MockSessionOf<MockKind>;

const store = createMockStore<MockSession>("utme-mocks");
export const { getMock, activeMock, listMocks, saveMock, updateMock, updateMockWith, clearMocksFor } = store;

import type { ComponentType, ReactNode } from "react";

/** A link as a prop: Next's own where there is a server to ask, the offline app's where there is not. */
export type LinkLike = ComponentType<{ href: string; className?: string; children?: ReactNode }>;

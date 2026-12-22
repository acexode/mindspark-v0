"use client";

import { LimitNotice } from "@/components/ui/limit-notice";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";

export function StartError({ error }: { error: { message: string; limited?: LimitKind } | null }) {
  if (!error) return null;
  if (error.limited) return <LimitNotice kind={error.limited} surface="homework" className="hw-form__limit" />;
  return (
    <p className="banner banner--error hw-form__error" role="alert">
      {error.message}
    </p>
  );
}

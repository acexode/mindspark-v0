import type { Said as Words } from "@/features/school-server/server/actions";

export function Said({ said }: { said: Words | null }) {
  return (
    <p className="srv-said" role="status" data-bad={said && !said.ok ? true : undefined}>
      {said?.message}
    </p>
  );
}

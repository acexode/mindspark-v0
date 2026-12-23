"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { myTestTime } from "@/features/classes/server/student-actions";

const CHECK_MS = 15_000;

/** On the page of a student who was cut off or missed a test: takes them in when their teacher gives them time. */
export function WaitForTime({ testId }: { testId: string }) {
  const router = useRouter();
  useEffect(() => {
    const check = async () => {
      if (document.hidden) return;
      const { clock, canStart } = await myTestTime(testId).catch(() => ({ clock: null, canStart: false }));
      // The page itself knows what to show: the paper for one, the start button for the other.
      if (clock || canStart) router.refresh();
    };
    const timer = window.setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [testId, router]);
  return null;
}

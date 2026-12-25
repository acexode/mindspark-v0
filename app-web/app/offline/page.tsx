import type { Metadata } from "next";
import { OfflineApp } from "@/features/offline/components/offline-app";

export const metadata: Metadata = { title: "Saved topics · Mindspark" };

/**
 * The one page the service worker keeps (docs/offline-design.md): the same for everyone, made at build time with no
 * cookie read, so nothing of a student's can ever be in it. It fills itself from the topics saved on the device.
 */
export const dynamic = "force-static";

export default function OfflinePage() {
  return <OfflineApp />;
}

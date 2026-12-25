import { redirect } from "next/navigation";
import { SavedPage } from "@/features/offline/components/saved-page";
import { savesForOffline } from "@/lib/server/mode";

export const metadata = { title: "Saved topics · Mindspark" };

/** What is kept on this device. The device knows; the server only decides whether this copy of Mindspark offers it. */
export default function SavedTopicsPage() {
  if (!savesForOffline()) redirect("/library");
  return <SavedPage />;
}

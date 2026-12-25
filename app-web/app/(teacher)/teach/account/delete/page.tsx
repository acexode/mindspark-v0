import { permanentRedirect } from "next/navigation";

export default function OldDeletePage() {
  permanentRedirect("/account/delete");
}

import { permanentRedirect } from "next/navigation";

/** Every adult has one account page now. */
export default function OldAccountPage() {
  permanentRedirect("/account");
}

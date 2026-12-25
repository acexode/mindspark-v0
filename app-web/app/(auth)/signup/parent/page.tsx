import { notFound } from "next/navigation";
import { ParentSignUp } from "@/features/family/components/parent-sign-up";
import { KeptInvite } from "@/features/invites/components/kept-invite";
import { keptInvite } from "@/lib/server/invites/keep";
import { schoolsAvailable } from "@/lib/server/schools/available";

export const metadata = { title: "Create a parent account — Mindspark" };

export default async function ParentSignUpPage() {
  if (!schoolsAvailable()) notFound();
  return (
    <>
      <KeptInvite />
      <ParentSignUp hasCode={(await keptInvite())?.kind === "family"} />
    </>
  );
}

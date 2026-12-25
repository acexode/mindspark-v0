import { SignUpForm } from "@/features/auth/components/signup-form";
import { KeptInvite } from "@/features/invites/components/kept-invite";
import { schoolsAvailable, schoolsCanSignUp } from "@/lib/server/schools/available";

export const metadata = { title: "Create your account — Mindspark" };

export default function SignUpPage() {
  return (
    <>
      <KeptInvite />
      <SignUpForm parents={schoolsAvailable()} schools={schoolsCanSignUp()} />
    </>
  );
}

import { SignUpForm } from "@/features/auth/components/signup-form";
import { KeptInvite } from "@/features/invites/components/kept-invite";

export const metadata = { title: "Create your account — Mindspark" };

export default function SignUpPage() {
  return (
    <>
      <KeptInvite />
      <SignUpForm />
    </>
  );
}

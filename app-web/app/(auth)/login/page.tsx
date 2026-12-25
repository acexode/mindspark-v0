import { LoginForm } from "@/features/auth/components/login-form";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { KeptInvite } from "@/features/invites/components/kept-invite";

export const metadata = { title: "Log in — Mindspark" };

export default function LoginPage() {
  return (
    <>
      <KeptInvite />
      <LoginForm schools={schoolsAvailable()} />
    </>
  );
}

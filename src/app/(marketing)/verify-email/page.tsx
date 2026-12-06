import Link from "next/link";
import { verifyEmailToken } from "@/lib/auth";
import { AuthCard } from "@/components/auth-card";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Confirm email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const user = await verifyEmailToken(token);

  if (!user) {
    return (
      <AuthCard title="Link expired" description="This confirmation link is invalid or has expired.">
        <p className="text-center text-sm text-muted-foreground">
          Sign in and use <span className="font-medium">Resend email</span> on your dashboard.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Email confirmed" description="Every tournament you've been added to is now linked to your account.">
      <Button nativeButton={false} render={<Link href="/admin" />} className="w-full">
        Go to dashboard
      </Button>
    </AuthCard>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getCurrentUser } from "@/features/auth/dal";
import { LoginForm } from "@/features/auth/auth-form";
import { HOME_BY_ROLE } from "@/features/auth/home";
import { safeRedirectPath } from "@/features/auth/schemas";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to book and manage your clinic appointments.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(safeRedirectPath(next, HOME_BY_ROLE[user.role]));

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mb-6 text-sm text-muted-foreground">Sign in to manage your appointments.</p>
      <Card className="p-6">
        <LoginForm next={next} />
      </Card>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Demo accounts: patient@clinic.test · dr.amal@clinic.test · admin@clinic.test, password{" "}
        <code className="rounded bg-muted px-1">Password123!</code>
      </p>
    </main>
  );
}

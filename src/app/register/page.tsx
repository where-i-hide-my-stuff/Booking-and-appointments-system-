import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getCurrentUser } from "@/features/auth/dal";
import { RegisterForm } from "@/features/auth/auth-form";
import { HOME_BY_ROLE } from "@/features/auth/home";
import { safeRedirectPath } from "@/features/auth/schemas";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create a free patient account to book clinic appointments online.",
};

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(safeRedirectPath(next, HOME_BY_ROLE[user.role]));

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mb-6 text-sm text-muted-foreground">It takes under a minute, then you can book.</p>
      <Card className="p-6">
        <RegisterForm next={next} />
      </Card>
    </main>
  );
}

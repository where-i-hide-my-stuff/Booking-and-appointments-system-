import Link from "next/link";
import { HeartPulse } from "lucide-react";
import { getCurrentUser } from "@/features/auth/dal";
import { HOME_BY_ROLE } from "@/features/auth/home";
import { buttonClasses, Button } from "@/components/ui/button";

const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME ?? "Cedar Family Clinic";

const HOME_LABEL = { patient: "My appointments", doctor: "My schedule", admin: "Dashboard" } as const;

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <HeartPulse className="size-4" aria-hidden />
          </span>
          {clinicName}
        </Link>
        <nav className="flex items-center gap-2">
          {user ? (
            <>
              {user.role === "patient" && (
                <Link href="/book" className={buttonClasses("primary", "sm", "hidden sm:inline-flex")}>
                  Book a visit
                </Link>
              )}
              <Link href={HOME_BY_ROLE[user.role]} className={buttonClasses("ghost", "sm")}>
                {HOME_LABEL[user.role]}
              </Link>
              <form action="/logout" method="post">
                <Button variant="secondary" size="sm" type="submit">
                  Sign out
                </Button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className={buttonClasses("ghost", "sm")}>
                Sign in
              </Link>
              <Link href="/register" className={buttonClasses("primary", "sm")}>
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

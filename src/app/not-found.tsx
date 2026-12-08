import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-sm font-medium uppercase tracking-widest text-primary">Error 404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">We can&apos;t find that page</h1>
      <p className="mt-3 text-muted-foreground">The link may be old or mistyped. Let&apos;s get you back on track.</p>
      <Link href="/" className={buttonClasses("primary", "lg", "mt-8")}>
        Back to the home page
      </Link>
    </main>
  );
}

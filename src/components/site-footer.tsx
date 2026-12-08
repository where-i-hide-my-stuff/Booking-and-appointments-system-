import Link from "next/link";

const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME ?? "Cedar Family Clinic";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border py-8 text-center text-sm text-muted-foreground">
      <p>
        © {new Date().getFullYear()} {clinicName}. Portfolio demo project: not a real clinic.
      </p>
      <p className="mt-2 flex justify-center gap-4">
        <Link href="/privacy" className="underline-offset-4 hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="underline-offset-4 hover:underline">
          Terms
        </Link>
      </p>
    </footer>
  );
}

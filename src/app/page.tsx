import Link from "next/link";
import { CalendarCheck, Clock, ShieldCheck, Stethoscope } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { listActiveDoctors, listActiveServices } from "@/features/catalog/queries";
import { formatPrice } from "@/lib/utils";

const steps = [
  { icon: Stethoscope, title: "Choose a service", text: "From a quick follow-up to a full health screening." },
  { icon: CalendarCheck, title: "Pick your doctor and time", text: "See real availability, with no phone calls." },
  { icon: ShieldCheck, title: "Get confirmation", text: "An email confirms your slot, and you can cancel online." },
];

export default async function Home() {
  const [services, doctors] = await Promise.all([listActiveServices(), listActiveDoctors()]);

  return (
    <main>
      <section className="border-b border-border bg-accent/60">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1.2fr_1fr] md:py-24">
          <div className="space-y-6">
            <p className="text-sm font-medium uppercase tracking-widest text-primary">Online booking</p>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              See a doctor without the waiting-room phone tag.
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              Choose your service, pick a doctor, and grab a time that suits you. Your booking is confirmed instantly
              and can never clash with another patient&apos;s.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/book" className={buttonClasses("primary", "lg")}>
                Book an appointment
              </Link>
              <a href="#services" className={buttonClasses("secondary", "lg")}>
                See services
              </a>
            </div>
          </div>
          <Card className="self-center p-6">
            <ol className="space-y-5">
              {steps.map(({ icon: Icon, title, text }, i) => (
                <li key={title} className="flex gap-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <p className="font-medium">
                      {i + 1}. {title}
                    </p>
                    <p className="text-sm text-muted-foreground">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </section>

      <section id="services" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight">Services</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => (
            <Card key={s.id} className="flex flex-col gap-2 p-5">
              <h3 className="font-medium">{s.name}</h3>
              <p className="flex-1 text-sm text-muted-foreground">{s.description}</p>
              <p className="flex items-center justify-between pt-2 text-sm">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="size-4" aria-hidden /> {s.durationMinutes} min
                </span>
                <span className="font-medium">{formatPrice(s.priceCents)}</span>
              </p>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-t border-border bg-muted/50">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Our doctors</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {doctors.map((d) => (
              <Card key={d.id} className="p-5">
                <div className="mb-3 grid size-12 place-items-center rounded-full bg-accent text-lg font-semibold text-primary">
                  {d.name.replace("Dr. ", "").charAt(0)}
                </div>
                <h3 className="font-medium">{d.name}</h3>
                <p className="text-sm text-primary">{d.specialty}</p>
                <p className="mt-2 text-sm text-muted-foreground">{d.bio}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

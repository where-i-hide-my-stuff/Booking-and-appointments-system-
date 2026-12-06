import type { AppointmentStatus } from "@/db/schema";
import { cn } from "@/lib/utils";

const styles: Record<AppointmentStatus, { label: string; cls: string }> = {
  booked: { label: "Upcoming", cls: "bg-accent text-primary" },
  completed: { label: "Completed", cls: "bg-success-soft text-success" },
  cancelled: { label: "Cancelled", cls: "bg-muted text-muted-foreground" },
  no_show: { label: "No-show", cls: "bg-warning-soft text-warning" },
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  const s = styles[status];
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", s.cls)}>{s.label}</span>;
}

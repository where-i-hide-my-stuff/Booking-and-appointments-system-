import { AdminNav } from "@/features/admin/admin-nav";
import { requireUser } from "@/features/auth/dal";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireUser(["admin"], "/admin");
  return (
    <>
      <AdminNav />
      {children}
    </>
  );
}

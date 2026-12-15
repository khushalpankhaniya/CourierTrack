import type { PropsWithChildren, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useToast } from "../../components/common/feedback";
import { AdminLayout, type BreadcrumbItem } from "../../components/layout";

export function AdminShell({
  title,
  description,
  breadcrumbs,
  actions,
  children,
}: PropsWithChildren<{
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
}>) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  async function handleLogout() {
    try {
      await signOut();
    } catch {
      showToast("The session could not be confirmed as closed.", "error");
    } finally {
      navigate("/login", { replace: true });
    }
  }

  return (
    <AdminLayout
      title={title}
      description={description}
      breadcrumbs={breadcrumbs}
      actions={actions}
      userName={user?.name ?? "Admin"}
      onLogout={() => void handleLogout()}
    >
      {children}
    </AdminLayout>
  );
}

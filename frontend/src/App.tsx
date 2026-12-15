import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "./auth/AuthContext";
import { LoadingScreen, default as LoginPage } from "./auth/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { AppProviders } from "./app/providers";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { ParcelsPage } from "./pages/admin/ParcelsPage";
import { CreateParcelPage } from "./pages/admin/CreateParcelPage";
import { ParcelDetailPage } from "./pages/admin/ParcelDetailPage";

function RoleHome() {
  /** Send authenticated users to the home area matching their role. */
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "admin" ? "/admin" : "/rider"} replace />;
}

function LoginRoute() {
  /** Prevent signed-in users from returning to the login form. */
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (user)
    return (
      <Navigate to={user.role === "admin" ? "/admin" : "/rider"} replace />
    );
  return <LoginPage />;
}

function ProtectedRoute({ role, children }: { role: "admin" | "rider"; children: ReactNode }) {
  /** Wait for session restoration, then enforce authentication and role at the UI boundary. */
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role)
    return (
      <Navigate to={user.role === "admin" ? "/admin" : "/rider"} replace />
    );
  return children;
}

function AdminRoutes() {
  return (
    <Routes>
      <Route index element={<AdminDashboardPage />} />
      <Route path="parcels" element={<ParcelsPage />} />
      <Route path="parcels/new" element={<CreateParcelPage />} />
      <Route path="parcels/:parcelId" element={<ParcelDetailPage />} />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProviders>
        <Routes>
          <Route path="/" element={<RoleHome />} />
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/admin/*" element={<ProtectedRoute role="admin"><AdminRoutes /></ProtectedRoute>} />
          <Route path="/rider/*" element={<ProtectedRoute role="rider"><DashboardPage role="rider" /></ProtectedRoute>} />
          <Route path="*" element={<RoleHome />} />
        </Routes>
      </AppProviders>
    </BrowserRouter>
  );
}

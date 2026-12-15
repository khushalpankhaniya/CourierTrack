import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import { LoadingScreen, default as LoginPage } from "./auth/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { AppProviders } from "./app/providers";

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

function ProtectedRoute({ role }: { role: "admin" | "rider" }) {
  /** Wait for session restoration, then enforce authentication and role at the UI boundary. */
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role)
    return (
      <Navigate to={user.role === "admin" ? "/admin" : "/rider"} replace />
    );
  return <DashboardPage role={role} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProviders>
        <Routes>
          <Route path="/" element={<RoleHome />} />
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/admin/*" element={<ProtectedRoute role="admin" />} />
          <Route path="/rider/*" element={<ProtectedRoute role="rider" />} />
          <Route path="*" element={<RoleHome />} />
        </Routes>
      </AppProviders>
    </BrowserRouter>
  );
}

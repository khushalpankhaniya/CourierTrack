import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function DashboardPage({ role }: { role: "admin" | "rider" }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState("");

  async function handleLogout() {
    /** Always return to login after the server has had a chance to revoke the session. */
    setLogoutError("");
    try {
      await signOut();
    } catch {
      setLogoutError("The session could not be confirmed as closed.");
    } finally {
      navigate("/login", { replace: true });
    }
  }

  if (!user) return null;

  return (
    <main className="grid min-h-screen place-items-center px-4 py-8">
      <section className="w-full max-w-xl rounded-2xl border border-default bg-surface p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">
          CourierTrack
        </p>
        <h1 className="mt-3 break-words text-2xl font-semibold text-primary">
          Welcome, {user.name}
        </h1>
        <p className="mt-2 text-sm text-secondary">
          Role: {role === "admin" ? "Admin" : "Rider"}
        </p>
        {logoutError && (
          <p className="mt-4 text-sm text-danger" role="alert">
            {logoutError}
          </p>
        )}
        <button
          className="mt-6 rounded-lg border border-default px-4 py-2.5 font-semibold text-primary hover:border-brand"
          onClick={() => void handleLogout()}
          type="button"
        >
          Logout
        </button>
      </section>
    </main>
  );
}

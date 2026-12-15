import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  getMe,
  logout as requestLogout,
  verifyCode,
  type AuthUser,
} from "../api/client";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  signIn: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Ask the server for the cookie-backed user before guards decide where to route.
    let active = true;
    const clearExpiredSession = () => {
      setUser(null);
      setLoading(false);
    };
    window.addEventListener("auth:expired", clearExpiredSession);
    void getMe()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      window.removeEventListener("auth:expired", clearExpiredSession);
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      async signIn(email, code) {
        // Keep only profile data in React; access and refresh secrets stay HttpOnly.
        const signedInUser = await verifyCode(email, code);
        setUser(signedInUser);
      },
      async signOut() {
        // Clear local state even if the logout request fails or the network is down.
        try {
          await requestLogout();
        } finally {
          setUser(null);
        }
      },
    }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  /** Provide a clear failure if auth state is accessed outside its application provider. */
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}

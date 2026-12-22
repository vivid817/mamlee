import { useQueryClient } from "@tanstack/react-query";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, loadToken, setToken, setUnauthorizedHandler, type AuthResult } from "../api/client";

type User = AuthResult["user"];
type AuthState = {
  status: "loading" | "signedOut" | "signedIn";
  user: User | null;
  signIn: (r: AuthResult) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);
export const useAuth = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthState["status"]>("loading");
  const [user, setUser] = useState<User | null>(null);
  const qc = useQueryClient();

  const signOut = useCallback(async () => {
    await setToken(null);
    setUser(null);
    qc.clear();
    setStatus("signedOut");
  }, [qc]);

  const signIn = useCallback(async (r: AuthResult) => {
    await setToken(r.token);
    qc.clear();
    setUser(r.user);
    setStatus("signedIn");
  }, [qc]);

  useEffect(() => {
    setUnauthorizedHandler(() => { void signOut(); });
    (async () => {
      const t = await loadToken();
      if (!t) return setStatus("signedOut");
      try {
        setUser(await api.me());
        setStatus("signedIn");
      } catch (e: any) {
        // Only drop the session when the server rejects it; keep it if the server is just unreachable.
        if (e?.status === 401) await signOut();
        else setStatus("signedOut");
      }
    })();
  }, [signOut]);

  const value = useMemo(() => ({ status, user, signIn, signOut }), [status, user, signIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

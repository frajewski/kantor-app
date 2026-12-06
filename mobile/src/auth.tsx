import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";
import type { User } from "./types";

interface Ctx {
  user: User | null; ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (p: { email: string; password: string; firstName: string; lastName: string }) => Promise<void>;
  signOut: () => Promise<void>;
}
const AuthContext = createContext<Ctx>(null as unknown as Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api.onAuthLost = () => setUser(null);
    api.init().then(setUser).finally(() => setReady(true));
  }, []);
  const value: Ctx = {
    user, ready,
    signIn: async (e, p) => setUser(await api.login(e, p)),
    signUp: async (p) => setUser(await api.register(p)),
    signOut: async () => { await api.logout(); setUser(null); },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);

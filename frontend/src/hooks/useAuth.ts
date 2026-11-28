import { create } from 'zustand';

export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  language: 'sr' | 'en';
  lastLoginAt: string | null;
  company: { id: string; name: string; logoUrl: string | null };
  roles: { code: string; name: string }[];
  permissions: string[];
  locations: { id: string; name: string; code: string }[];
}

interface AuthState {
  accessToken: string | null;
  user: CurrentUser | null;
  /** true once the initial session restore attempt has finished */
  ready: boolean;
  setSession: (token: string, user: CurrentUser) => void;
  setUser: (user: CurrentUser) => void;
  clear: () => void;
  markReady: () => void;
}

/** Access token lives only in memory; the refresh token is an httpOnly cookie. */
export const useAuth = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  ready: false,
  setSession: (accessToken, user) => set({ accessToken, user }),
  setUser: (user) => set({ user }),
  clear: () => set({ accessToken: null, user: null }),
  markReady: () => set({ ready: true }),
}));

export function hasPermission(user: CurrentUser | null, ...required: string[]) {
  if (!user) return false;
  return required.every((p) => user.permissions.includes(p));
}

export function useCan(...required: string[]) {
  const user = useAuth((s) => s.user);
  return hasPermission(user, ...required);
}

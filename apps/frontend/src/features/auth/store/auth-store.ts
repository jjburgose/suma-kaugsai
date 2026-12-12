'use client';

import type { AuthUser, PermissionCode } from '@suma-kaugsai/shared-types';
import { create } from 'zustand';

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  status: AuthStatus;
  setLoading: () => void;
  setSession: (accessToken: string, user: AuthUser) => void;
  setUser: (user: AuthUser) => void;
  clearSession: () => void;
  hasPermission: (permission: PermissionCode) => boolean;
  hasAnyPermission: (permissions: PermissionCode[]) => boolean;
}

/**
 * El Access Token reside únicamente en memoria (Zustand).
 * Nunca se persiste en localStorage/sessionStorage; la continuidad de sesión
 * depende exclusivamente de la cookie HttpOnly rotativa del Refresh Token.
 */
export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  user: null,
  status: 'idle',
  setLoading: () => set({ status: 'loading' }),
  setSession: (accessToken, user) =>
    set({
      accessToken,
      user,
      status: 'authenticated',
    }),
  setUser: (user) => set({ user }),
  clearSession: () =>
    set({
      accessToken: null,
      user: null,
      status: 'unauthenticated',
    }),
  hasPermission: (permission) => {
    const user = get().user;
    if (!user) return false;
    return user.permissions.includes(permission);
  },
  hasAnyPermission: (permissions) => {
    const user = get().user;
    if (!user) return false;
    return permissions.some((p) => user.permissions.includes(p));
  },
}));

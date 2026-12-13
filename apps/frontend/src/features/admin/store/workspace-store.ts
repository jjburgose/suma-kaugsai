'use client';

import { create } from 'zustand';

interface AdminWorkspaceState {
  activeStoreId: string;
  activeCabinHostId: string;
  setActiveStoreId: (id: string) => void;
  setActiveCabinHostId: (id: string) => void;
  resetWorkspace: () => void;
}

export const useAdminWorkspaceStore = create<AdminWorkspaceState>((set) => ({
  activeStoreId: 'all',
  activeCabinHostId: 'all',
  setActiveStoreId: (id) => set({ activeStoreId: id || 'all' }),
  setActiveCabinHostId: (id) => set({ activeCabinHostId: id || 'all' }),
  resetWorkspace: () => set({ activeStoreId: 'all', activeCabinHostId: 'all' }),
}));

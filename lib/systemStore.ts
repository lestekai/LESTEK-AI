'use client';

import { create } from 'zustand';

export interface SystemFeatures {
  ai_coach: boolean;
  social_feed: boolean;
  store: boolean;
}

export interface SystemSettingsState {
  maintenance: boolean;
  version: string;
  features: SystemFeatures;
  loaded: boolean;
  setSystemSettings: (settings: {
    maintenance?: boolean;
    version?: string;
    features?: Partial<SystemFeatures>;
  }) => void;
  resetSystemSettings: () => void;
}

const DEFAULT_FEATURES: SystemFeatures = {
  ai_coach: true,
  social_feed: false,
  store: true,
};

export const useSystemStore = create<SystemSettingsState>((set) => ({
  maintenance: false,
  version: '1.5.0-beta',
  features: { ...DEFAULT_FEATURES },
  loaded: false,
  setSystemSettings: (settings) =>
    set((state) => ({
      maintenance: settings.maintenance ?? state.maintenance,
      version: settings.version ?? state.version,
      features: {
        ...state.features,
        ...(settings.features || {}),
      },
      loaded: true,
    })),
  resetSystemSettings: () =>
    set({
      maintenance: false,
      version: '1.5.0-beta',
      features: { ...DEFAULT_FEATURES },
      loaded: false,
    }),
}));

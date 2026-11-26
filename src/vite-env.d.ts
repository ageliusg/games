/// <reference types="vite/client" />

interface Window {
  AgeliusAds?: {
    isActive: () => boolean;
    triggerBreak: (opts: {
      type?: 'next' | 'start' | 'pause' | 'browse' | 'reward';
      name?: string;
      audioCtx?: AudioContext | null;
      beforeAd?: () => void;
      afterAd?: () => void;
      afterBreak?: () => void;
    }) => void;
  };
}

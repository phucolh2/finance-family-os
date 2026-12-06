import React, { createContext, useContext, useState, useCallback } from 'react';

export type ShareMode = 'couple_card' | 'screen';

export interface ShareModalOptions {
  defaultMode?: ShareMode;
  targetSelector?: string;
  screenTitle?: string;
  filenamePrefix?: string;
  defaultNote?: string;
  customTextSummary?: string;
}

interface ShareContextValue {
  isOpen: boolean;
  sessionId: number;
  options: ShareModalOptions;
  openShareModal: (opts?: ShareModalOptions) => void;
  closeShareModal: () => void;
}

const ShareContext = createContext<ShareContextValue | null>(null);

export const ShareScreenshotProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState(0);
  const [options, setOptions] = useState<ShareModalOptions>({});

  const openShareModal = useCallback((opts?: ShareModalOptions) => {
    setOptions(opts || {});
    setSessionId((id) => id + 1);
    setIsOpen(true);
  }, []);

  const closeShareModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <ShareContext.Provider value={{ isOpen, sessionId, options, openShareModal, closeShareModal }}>
      {children}
    </ShareContext.Provider>
  );
};

const noopShareHandler = (): void => undefined;

const NOOP_SHARE_CTX: ShareContextValue = {
  isOpen: false,
  sessionId: 0,
  options: {},
  openShareModal: noopShareHandler,
  closeShareModal: noopShareHandler,
};

/**
 * Hook truy cập modal chụp màn hình & gửi Messenger.
 * Tự động trả về fallback an toàn nếu component được render độc lập trong unit test.
 */
export function useShareModal(): ShareContextValue {
  const ctx = useContext(ShareContext);
  return ctx ?? NOOP_SHARE_CTX;
}

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BankDetailsModal from '../BankDetailsModal';

vi.mock('@/contexts/TranslationContext', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/contexts/TranslationContext')>();
  const en = (await import('@/locales/en.json')).default;
  const lookup = (key: string, params?: Record<string, string | number>) => {
    const value = key
      .split('.')
      .reduce<unknown>((node, k) => (node as Record<string, unknown>)?.[k], en);
    if (typeof value !== 'string') return key;
    return Object.entries(params ?? {}).reduce(
      (acc, [k, v]) => acc.replace(`{${k}}`, String(v)),
      value,
    );
  };
  return {
    ...actual,
    useTranslation: () => ({ t: lookup, locale: 'en', setLocale: () => {} }),
  };
});

vi.mock('@/lib/chatTelemetry', () => ({
  chatTelemetry: {
    fiatPayoutStep: vi.fn(),
  },
}));

vi.mock('@/hooks/useNotifications', () => ({
  useNotifications: () => ({
    addNotification: vi.fn(),
  }),
}));

vi.mock('@/hooks/useBeneficiaries', () => ({
  useBeneficiaries: () => ({
    beneficiaries: [],
    isLoaded: true,
    addBeneficiary: vi.fn(),
    renameBeneficiary: vi.fn(),
    deleteBeneficiary: vi.fn(),
  }),
}));

vi.mock('@/hooks/useTxHistory', () => ({
  useTxHistory: () => ({
    addEntry: vi.fn(),
  }),
}));

vi.mock('@/hooks/useIdempotentAction', () => ({
  useIdempotentAction: () => ({
    execute: async (fn: (key: string) => Promise<void>) => {
      await fn('test-key');
      return null;
    },
    isProcessing: false,
  }),
}));

vi.mock('@/hooks/useAccessibleModal', () => ({
  useAccessibleModal: vi.fn(),
}));

vi.mock('@/lib/clientSession', () => ({
  getOrCreateClientSessionId: () => 'test-session-id',
}));

describe('BankDetailsModal accessibility', () => {
  it('renders a polite live region for announcements', () => {
    render(
      <BankDetailsModal
        isOpen={true}
        onClose={() => undefined}
        xlmAmount={100}
      />,
    );

    const liveRegion = screen.getByRole('status');
    expect(liveRegion).toHaveAttribute('aria-live', 'polite');
    expect(liveRegion).toHaveAttribute('aria-atomic', 'true');
  });
});

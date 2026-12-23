'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStellarWallet } from '@/contexts/StellarWalletContext';
import {
  CircuitBreakerState,
  getCircuitBreakerState,
  resetCircuitBreaker,
  setCircuitBreakerThreshold,
} from '@/lib/stellarContract';

interface Feedback {
  kind: 'success' | 'error';
  text: string;
}

export default function AdminCircuitBreakerPanel() {
  const { connection, signTx } = useStellarWallet();
  const [state, setState] = useState<CircuitBreakerState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [thresholdInput, setThresholdInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const load = useCallback(async () => {
    try {
      setState(await getCircuitBreakerState());
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to load circuit breaker state',
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (label: string, action: () => Promise<string>) => {
    setBusy(true);
    setFeedback(null);
    try {
      const hash = await action();
      setFeedback({ kind: 'success', text: `${label} confirmed (${hash})` });
      await load();
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : `${label} failed`,
      });
    } finally {
      setBusy(false);
    }
  };

  const trimmed = thresholdInput.trim();
  const newThreshold = /^\d+$/.test(trimmed) ? BigInt(trimmed) : null;
  const canAct = connection.isConnected && !busy;

  return (
    <section
      className="theme-surface rounded-lg shadow p-6"
      aria-labelledby="circuit-breaker-heading"
    >
      <div className="flex items-center justify-between mb-4">
        <h2
          id="circuit-breaker-heading"
          className="text-lg font-semibold theme-text-primary"
        >
          Circuit Breaker
        </h2>
        {state && (
          <span
            className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
              state.tripped ? 'theme-soft-warning' : 'theme-text-muted'
            }`}
          >
            {state.tripped ? 'Tripped' : 'Normal'}
          </span>
        )}
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-red-400 mb-4">
          {loadError}
        </p>
      )}

      {state && (
        <dl className="grid grid-cols-2 gap-4 text-sm mb-6">
          <div>
            <dt className="theme-text-muted">Threshold</dt>
            <dd className="theme-text-primary font-medium">
              {state.threshold.toString()}
            </dd>
          </div>
          <div>
            <dt className="theme-text-muted">Reset window</dt>
            <dd className="theme-text-primary font-medium">
              {state.resetWindowLedgers.toLocaleString()} ledgers
            </dd>
          </div>
        </dl>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end mb-4">
        <label className="flex-1 text-sm theme-text-secondary">
          New threshold (stroops)
          <input
            type="text"
            inputMode="numeric"
            value={thresholdInput}
            onChange={(e) => setThresholdInput(e.target.value)}
            className="mt-1 w-full rounded-lg border theme-input-border px-3 py-2 theme-text-primary"
          />
        </label>
        <button
          type="button"
          disabled={newThreshold === null || !canAct}
          onClick={() =>
            newThreshold !== null &&
            void run('Threshold update', () =>
              setCircuitBreakerThreshold(
                connection.address,
                newThreshold,
                signTx,
              ),
            )
          }
          className="theme-primary-button px-4 py-2 rounded-lg font-medium disabled:opacity-50"
        >
          Set threshold
        </button>
      </div>

      <button
        type="button"
        disabled={!state?.tripped || !canAct}
        onClick={() =>
          void run('Circuit breaker reset', () =>
            resetCircuitBreaker(connection.address, signTx),
          )
        }
        className="w-full px-4 py-2 rounded-lg font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
      >
        Reset circuit breaker
      </button>

      {!connection.isConnected && (
        <p className="text-xs theme-text-muted mt-3">
          Connect the admin wallet to change the circuit breaker.
        </p>
      )}
      {feedback && (
        <p
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`text-sm mt-3 break-all ${
            feedback.kind === 'error' ? 'text-red-400' : 'text-green-400'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
}

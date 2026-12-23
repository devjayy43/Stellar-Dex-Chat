'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStellarWallet } from '@/contexts/StellarWalletContext';
import {
  approveMultisigAction,
  executeMultisigAction,
  getMultisigProposal,
  getMultisigSigners,
  getMultisigThreshold,
  MultisigProposalInfo,
  proposeCircuitBreakerThreshold,
  revokeMultisigApproval,
} from '@/lib/stellarContract';

/** Proposal ids are sequential from 0; stop probing after this many. */
const MAX_PROPOSAL_SCAN = 50;

interface Feedback {
  kind: 'success' | 'error';
  text: string;
}

async function loadProposals(): Promise<MultisigProposalInfo[]> {
  const found: MultisigProposalInfo[] = [];
  for (let id = 0; id < MAX_PROPOSAL_SCAN; id += 1) {
    const proposal = await getMultisigProposal(id);
    if (!proposal) break;
    found.push(proposal);
  }
  return found;
}

export default function AdminMultisigPanel() {
  const { connection, signTx } = useStellarWallet();
  const [threshold, setThreshold] = useState<number | null>(null);
  const [signers, setSigners] = useState<string[]>([]);
  const [proposals, setProposals] = useState<MultisigProposalInfo[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newThresholdInput, setNewThresholdInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, s, p] = await Promise.all([
        getMultisigThreshold(),
        getMultisigSigners(),
        loadProposals(),
      ]);
      setThreshold(t);
      setSigners(s);
      setProposals(p);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to load multisig state',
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

  const address = connection.address;
  const canAct = connection.isConnected && !busy;
  const isSigner = signers.includes(address);
  const trimmed = newThresholdInput.trim();
  const newThreshold = /^\d+$/.test(trimmed) ? BigInt(trimmed) : null;

  return (
    <section
      className="theme-surface rounded-lg shadow p-6"
      aria-labelledby="multisig-heading"
    >
      <div className="flex items-center justify-between mb-4">
        <h2
          id="multisig-heading"
          className="text-lg font-semibold theme-text-primary"
        >
          Multisig Proposals
        </h2>
        {threshold !== null && (
          <span className="text-sm theme-text-muted">
            Threshold {threshold} of {signers.length}
          </span>
        )}
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-red-400 mb-4">
          {loadError}
        </p>
      )}

      {proposals.length === 0 ? (
        <p className="text-sm theme-text-muted mb-4">No proposals yet.</p>
      ) : (
        <ul className="space-y-3 mb-6">
          {proposals.map((p) => {
            const approved = p.approvals.includes(address);
            const ready = threshold !== null && p.approvals.length >= threshold;
            return (
              <li
                key={p.id}
                className="theme-border border rounded-lg p-4 text-sm"
              >
                <div className="flex justify-between mb-2">
                  <span className="font-medium theme-text-primary">
                    #{p.id} · {p.opType}
                  </span>
                  <span className="theme-text-muted">
                    {p.executed
                      ? 'Executed'
                      : ready
                        ? 'Ready to execute'
                        : 'Pending'}
                  </span>
                </div>
                <p className="theme-text-muted mb-3">
                  Approvals: {p.approvals.length}
                  {threshold !== null ? ` / ${threshold}` : ''}
                </p>
                {!p.executed && (
                  <div className="flex flex-wrap gap-2">
                    {isSigner && !approved && (
                      <button
                        type="button"
                        disabled={!canAct}
                        onClick={() =>
                          void run(`Approval #${p.id}`, () =>
                            approveMultisigAction(address, p.id, signTx),
                          )
                        }
                        className="theme-primary-button px-3 py-1 rounded-lg disabled:opacity-50"
                      >
                        Approve
                      </button>
                    )}
                    {approved && (
                      <button
                        type="button"
                        disabled={!canAct}
                        onClick={() =>
                          void run(`Revocation #${p.id}`, () =>
                            revokeMultisigApproval(address, p.id, signTx),
                          )
                        }
                        className="px-3 py-1 rounded-lg border theme-border disabled:opacity-50"
                      >
                        Revoke
                      </button>
                    )}
                    {ready && (
                      <button
                        type="button"
                        disabled={!canAct}
                        onClick={() =>
                          void run(`Execution #${p.id}`, () =>
                            executeMultisigAction(address, p.id, signTx),
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                      >
                        Execute
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="theme-border border-t pt-4">
        <p className="text-sm theme-text-secondary mb-2">
          Propose a new circuit breaker threshold (stroops)
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            inputMode="numeric"
            aria-label="Proposed threshold"
            value={newThresholdInput}
            onChange={(e) => setNewThresholdInput(e.target.value)}
            className="flex-1 rounded-lg border theme-input-border px-3 py-2 theme-text-primary"
          />
          <button
            type="button"
            disabled={newThreshold === null || !canAct || !isSigner}
            onClick={() =>
              newThreshold !== null &&
              void run('Proposal', () =>
                proposeCircuitBreakerThreshold(address, newThreshold, signTx),
              )
            }
            className="theme-primary-button px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            Propose
          </button>
        </div>
        {connection.isConnected && !isSigner && (
          <p className="text-xs theme-text-muted mt-2">
            The connected wallet is not a multisig signer.
          </p>
        )}
      </div>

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

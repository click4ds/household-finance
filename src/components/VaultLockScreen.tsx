import React, { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { validatePasskeyFormat } from '../db/cryptoVault';

interface VaultLockScreenProps {
  mode: 'setup' | 'unlock';
  hasLegacyPlaintextData: boolean;
  envPasscodeConfigured: boolean;
  onCompleteSetup: (passkey: string) => Promise<{ ok: boolean; error?: string }>;
  onUnlock: (passkey: string) => Promise<{ ok: boolean; error?: string }>;
}

export const VaultLockScreen: React.FC<VaultLockScreenProps> = ({
  mode,
  hasLegacyPlaintextData,
  envPasscodeConfigured,
  onCompleteSetup,
  onUnlock,
}) => {
  const [passkey, setPasskey] = useState('');
  const [confirmPasskey, setConfirmPasskey] = useState('');
  const [showPasskey, setShowPasskey] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedCount, setFailedCount] = useState(0);
  const [lockedUntilMs, setLockedUntilMs] = useState<number>(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (Date.now() < lockedUntilMs) {
      const secs = Math.ceil((lockedUntilMs - Date.now()) / 1000);
      setError(`Too many incorrect attempts. Please wait ${secs}s before retrying.`);
      return;
    }

    const check = validatePasskeyFormat(passkey);
    if (!check.valid) {
      setError(check.error || 'Invalid passkey.');
      return;
    }

    if (mode === 'setup' && check.normalized !== confirmPasskey.trim()) {
      setError('Passkeys do not match. Please re-enter the same passkey.');
      return;
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'setup'
          ? await onCompleteSetup(check.normalized)
          : await onUnlock(check.normalized);

      if (!res.ok) {
        const nextFailed = failedCount + 1;
        setFailedCount(nextFailed);
        if (nextFailed >= 5) {
          setLockedUntilMs(Date.now() + 30_000);
        }
        setError(
          res.error ||
            (mode === 'setup'
              ? 'Could not configure vault passkey.'
              : 'Incorrect passkey. Access denied.')
        );
      } else {
        setFailedCount(0);
        setPasskey('');
        setConfirmPasskey('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#ECEEF2] text-zinc-900 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md glossy-shell rounded-[28px] p-6 sm:p-8 space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-full bg-[#F95B1A] text-white flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_8px_rgba(249,91,26,0.28)]">
              <Wallet className="w-5 h-5" />
            </span>
            <div>
              <div className="font-display font-bold text-base text-zinc-900 tracking-tight">
                Family Finance
              </div>
              <div className="text-[11px] text-zinc-500">
                AES-256-GCM Encrypted Household Vault
              </div>
            </div>
          </div>

          <span className="w-9 h-9 rounded-full bg-white border border-zinc-200 text-zinc-700 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,1)]">
            {mode === 'setup' ? (
              <KeyRound className="w-4 h-4 text-[#F95B1A]" />
            ) : (
              <Lock className="w-4 h-4 text-[#18181B]" />
            )}
          </span>
        </div>

        {/* Main Card */}
        <div className="glossy-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-zinc-900 tracking-tight">
              {mode === 'setup'
                ? 'Set Up Vault Passkey'
                : 'Unlock Family Ledger'}
            </h1>
            <p className="text-xs text-zinc-500 leading-relaxed">
              {mode === 'setup'
                ? 'Enter a 6-digit PIN or alphanumeric passkey (6–32 chars). The same passkey encrypts your local IndexedDB database and all downloaded JSON backups by default.'
                : 'Enter your passkey to decrypt your local IndexedDB database and access household financial records.'}
            </p>
          </div>

          {mode === 'setup' && hasLegacyPlaintextData && (
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#F95B1A] shrink-0 mt-0.5" />
              <span>
                Existing browser records were detected and will be automatically encrypted in place once you save your passkey.
              </span>
            </div>
          )}

          {envPasscodeConfigured && (
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Published server passkey gate is active. Enter your configured vault passkey to unlock.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="vault-passkey"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                {mode === 'setup' ? 'Create Passkey (6+ digits or chars)' : 'Vault Passkey'}
              </label>
              <div className="relative">
                <input
                  id="vault-passkey"
                  type={showPasskey ? 'text' : 'password'}
                  autoFocus
                  autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  maxLength={32}
                  placeholder="Enter passkey..."
                  value={passkey}
                  onChange={(e) => setPasskey(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono tracking-wider border border-zinc-300 rounded-xl bg-white text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPasskey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  aria-label={showPasskey ? 'Hide passkey' : 'Show passkey'}
                >
                  {showPasskey ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'setup' && (
              <div>
                <label
                  htmlFor="vault-passkey-confirm"
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  Confirm Passkey
                </label>
                <input
                  id="vault-passkey-confirm"
                  type={showPasskey ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  maxLength={32}
                  placeholder="Re-enter passkey..."
                  value={confirmPasskey}
                  onChange={(e) => setConfirmPasskey(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tracking-wider border border-zinc-300 rounded-xl bg-white text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                />
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-5 text-xs sm:text-sm font-semibold rounded-full glossy-btn-dark transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? mode === 'setup'
                  ? 'Encrypting Database...'
                  : 'Decrypting Vault...'
                : mode === 'setup'
                ? 'Save Passkey & Encrypt Database'
                : 'Unlock Encrypted Vault'}
            </button>
          </form>
        </div>

        <div className="text-[11px] text-zinc-500 text-center leading-relaxed px-2">
          All card records, loan schedules, PDF statements, and backups are encrypted locally with PBKDF2-SHA256 &amp; AES-256-GCM.
        </div>
      </div>
    </div>
  );
};

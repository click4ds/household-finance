import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FlaskConical,
  HardDrive,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { AppSettings } from '../../types/finance';
import { estimateStorageQuota } from '../../db/database';
import { validatePasskeyFormat } from '../../db/cryptoVault';
import { formatDateDisplay } from '../../utils/calculations';
import { runFinancialVerificationTests, TestCaseResult } from '../../utils/financeTests';

interface SettingsViewProps {
  appSettings: AppSettings;
  pdfCount: number;
  onExportBackup: (includePdfs: boolean, customPasskey?: string) => Promise<void>;
  onRestoreBackup: (
    jsonObj: unknown,
    backupPasskey?: string
  ) => Promise<{ ok: boolean; needsPasskey?: boolean; error?: string }>;
  onResetAllData: () => Promise<void>;
  onChangePasskey: (
    currentPasskey: string,
    newPasskey: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLockVault: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  appSettings,
  pdfCount,
  onExportBackup,
  onRestoreBackup,
  onResetAllData,
  onChangePasskey,
  onLockVault,
}) => {
  const [includePdfs, setIncludePdfs] = useState(true);
  const [useVaultPasskeyForBackup, setUseVaultPasskeyForBackup] = useState(true);
  const [customBackupPasskey, setCustomBackupPasskey] = useState('');

  // Pending encrypted backup requiring manual passkey prompt
  const [pendingRestoreJson, setPendingRestoreJson] = useState<unknown | null>(null);
  const [pendingRestorePasskey, setPendingRestorePasskey] = useState('');

  // Passkey change state
  const [currentPasskey, setCurrentPasskey] = useState('');
  const [newPasskey, setNewPasskey] = useState('');
  const [confirmNewPasskey, setConfirmNewPasskey] = useState('');
  const [passkeyMsg, setPasskeyMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [updatingPasskey, setUpdatingPasskey] = useState(false);

  const [quota, setQuota] = useState<{
    usedBytes: number | null;
    quotaBytes: number | null;
  }>({ usedBytes: null, quotaBytes: null });
  const [statusMsg, setStatusMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [testResults, setTestResults] = useState<TestCaseResult[] | null>(null);
  const [runningTests, setRunningTests] = useState(false);

  useEffect(() => {
    estimateStorageQuota().then(setQuota);
  }, [pdfCount]);

  const formatMB = (bytes: number | null) =>
    bytes !== null ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : 'Unavailable';

  const handleExportClick = async () => {
    setStatusMsg(null);
    if (!useVaultPasskeyForBackup) {
      const check = validatePasskeyFormat(customBackupPasskey);
      if (!check.valid) {
        setStatusMsg({
          type: 'err',
          text: check.error || 'Enter a valid 6+ character passkey for backup encryption.',
        });
        return;
      }
    }
    try {
      await onExportBackup(
        includePdfs,
        useVaultPasskeyForBackup ? undefined : customBackupPasskey.trim()
      );
      setStatusMsg({
        type: 'ok',
        text: 'Encrypted AES-256-GCM JSON backup downloaded successfully.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to export encrypted backup.',
      });
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    setPendingRestoreJson(null);
    setPendingRestorePasskey('');

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (
        !window.confirm(
          'Restoring this backup will replace current local IndexedDB records with the backup contents. Continue?'
        )
      ) {
        return;
      }
      const res = await onRestoreBackup(parsed);
      if (res.ok) {
        setStatusMsg({
          type: 'ok',
          text: 'Encrypted backup decrypted and restored into IndexedDB successfully.',
        });
      } else if (res.needsPasskey) {
        setPendingRestoreJson(parsed);
        setStatusMsg({
          type: 'err',
          text: 'This backup uses a different passkey than your current vault. Enter the backup passkey below to decrypt and restore.',
        });
      } else {
        setStatusMsg({
          type: 'err',
          text: res.error || 'Backup restoration failed.',
        });
      }
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Invalid JSON file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleDecryptPendingRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingRestoreJson) return;
    const res = await onRestoreBackup(pendingRestoreJson, pendingRestorePasskey);
    if (res.ok) {
      setPendingRestoreJson(null);
      setPendingRestorePasskey('');
      setStatusMsg({
        type: 'ok',
        text: 'Encrypted backup decrypted and restored into IndexedDB successfully.',
      });
    } else {
      setStatusMsg({
        type: 'err',
        text: res.error || 'Incorrect passkey for this backup file.',
      });
    }
  };

  const handleChangePasskeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasskeyMsg(null);
    const check = validatePasskeyFormat(newPasskey);
    if (!check.valid) {
      setPasskeyMsg({
        type: 'err',
        text: check.error || 'Invalid new passkey.',
      });
      return;
    }
    if (check.normalized !== confirmNewPasskey.trim()) {
      setPasskeyMsg({
        type: 'err',
        text: 'New passkeys do not match.',
      });
      return;
    }

    setUpdatingPasskey(true);
    const res = await onChangePasskey(currentPasskey, check.normalized);
    setUpdatingPasskey(false);

    if (res.ok) {
      setCurrentPasskey('');
      setNewPasskey('');
      setConfirmNewPasskey('');
      setPasskeyMsg({
        type: 'ok',
        text: 'Vault passkey updated and all IndexedDB records re-encrypted.',
      });
    } else {
      setPasskeyMsg({
        type: 'err',
        text: res.error || 'Failed to change vault passkey.',
      });
    }
  };

  const handleRunTests = async () => {
    setRunningTests(true);
    const res = await runFinancialVerificationTests();
    setTestResults(res);
    setRunningTests(false);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Encrypted JSON Backup & Restoration */}
      <section className="glossy-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#F95B1A]" />
              <h2 className="font-display text-base font-semibold text-zinc-900">
                Encrypted Backup &amp; Restoration (AES-256-GCM)
              </h2>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Downloaded backups are encrypted client-side using your active vault passkey by default so exported files cannot be read without your passkey.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 text-xs">
              <div className="font-medium text-zinc-900">
                Last Backup:{' '}
                {appSettings.lastBackupAt
                  ? formatDateDisplay(appSettings.lastBackupAt.slice(0, 10))
                  : 'No backup exported yet'}
              </div>
              <label className="flex items-center gap-2 text-zinc-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePdfs}
                  onChange={(e) => setIncludePdfs(e.target.checked)}
                  className="rounded border-zinc-300 accent-[#18181B]"
                />
                <span>
                  Include {pdfCount} stored PDF document(s) in encrypted backup
                </span>
              </label>
              <label className="flex items-center gap-2 text-zinc-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useVaultPasskeyForBackup}
                  onChange={(e) => setUseVaultPasskeyForBackup(e.target.checked)}
                  className="rounded border-zinc-300 accent-[#18181B]"
                />
                <span>
                  Encrypt backup with current vault passkey (default)
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportClick}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-full glossy-btn-dark transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#F95B1A]" />
                <span>Export Encrypted Backup</span>
              </button>

              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-full glossy-btn-light transition-colors cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Restore Backup</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileImport}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {!useVaultPasskeyForBackup && (
            <div className="pt-2 border-t border-zinc-200 max-w-xs">
              <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                Custom Backup Encryption Passkey (6–32 chars)
              </label>
              <input
                type="password"
                placeholder="Enter custom backup passkey..."
                value={customBackupPasskey}
                onChange={(e) => setCustomBackupPasskey(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-xl bg-white"
              />
            </div>
          )}

          {pendingRestoreJson !== null && (
            <form
              onSubmit={handleDecryptPendingRestore}
              className="pt-3 border-t border-zinc-200 flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[200px] max-w-xs">
                <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                  Enter Backup Passkey to Decrypt
                </label>
                <input
                  type="password"
                  required
                  placeholder="Backup passkey..."
                  value={pendingRestorePasskey}
                  onChange={(e) => setPendingRestorePasskey(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-xl bg-white"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold rounded-full glossy-btn-dark cursor-pointer"
              >
                Decrypt &amp; Restore
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingRestoreJson(null);
                  setPendingRestorePasskey('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-full glossy-btn-light cursor-pointer"
              >
                Cancel
              </button>
            </form>
          )}
        </div>

        {statusMsg && (
          <div
            className={`p-3 rounded-xl text-xs border flex items-center gap-2 ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {statusMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}
      </section>

      {/* Vault Passkey & Database Encryption */}
      <section className="glossy-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#F95B1A]" />
              <h2 className="font-display text-base font-semibold text-zinc-900">
                Vault Passkey &amp; Database Encryption
              </h2>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              All IndexedDB tables are encrypted at rest with PBKDF2-SHA256 &amp; AES-256-GCM. Changing your passkey re-encrypts every record immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onLockVault}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full glossy-btn-light cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-[#F95B1A]" />
            <span>Lock Vault Now</span>
          </button>
        </div>

        <form
          onSubmit={handleChangePasskeySubmit}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-zinc-50 border border-zinc-200"
        >
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 mb-1">
              Current Passkey
            </label>
            <input
              type="password"
              required
              placeholder="Current passkey"
              value={currentPasskey}
              onChange={(e) => setCurrentPasskey(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-xl bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 mb-1">
              New Passkey (6+ digits/chars)
            </label>
            <input
              type="password"
              required
              minLength={6}
              maxLength={32}
              placeholder="New passkey"
              value={newPasskey}
              onChange={(e) => setNewPasskey(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-xl bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 mb-1">
              Confirm New Passkey
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                required
                minLength={6}
                maxLength={32}
                placeholder="Confirm"
                value={confirmNewPasskey}
                onChange={(e) => setConfirmNewPasskey(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-zinc-300 rounded-xl bg-white"
              />
              <button
                type="submit"
                disabled={updatingPasskey}
                className="px-4 py-1.5 text-xs font-semibold rounded-full glossy-btn-dark shrink-0 cursor-pointer disabled:opacity-60"
              >
                {updatingPasskey ? 'Saving...' : 'Update'}
              </button>
            </div>
          </div>
        </form>

        {passkeyMsg && (
          <div
            className={`p-3 rounded-xl text-xs border flex items-center gap-2 ${
              passkeyMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {passkeyMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{passkeyMsg.text}</span>
          </div>
        )}
      </section>

      {/* Local Browser Storage & Limitations */}
      <section className="glossy-card rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-[#F95B1A]" />
          <h2 className="font-display text-base font-semibold text-zinc-900">
            Local Storage &amp; Data Safety
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
            <div className="text-zinc-500">Recommended Billing Timeline</div>
            <div className="font-semibold text-zinc-900 mt-0.5">
              Dec 2026 Bills → Jan 2027 Obligations (INR ₹)
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
            <div className="text-zinc-500">IndexedDB Usage</div>
            <div className="font-mono font-semibold text-zinc-900 mt-0.5">
              {formatMB(quota.usedBytes)} / {formatMB(quota.quotaBytes)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
            <div className="text-zinc-500">Stored PDF Documents</div>
            <div className="font-mono font-semibold text-zinc-900 mt-0.5">
              {pdfCount} file(s)
            </div>
          </div>
        </div>

        <p className="text-xs text-zinc-600 leading-relaxed">
          <strong>Browser Storage Notice:</strong> Encrypted IndexedDB records persist across browser restarts and refreshes, but clearing site data or switching browsers will remove local records unless restored from an encrypted JSON backup.
        </p>

        <div className="pt-2">
          <button
            type="button"
            onClick={async () => {
              if (
                window.confirm(
                  'Reset all local data back to the fresh baseline (3 family profiles + 17 preloaded credit cards, zero transactions/loans)? Your vault passkey stays active. Export an encrypted backup first if needed.'
                )
              ) {
                await onResetAllData();
                setStatusMsg({
                  type: 'ok',
                  text: 'Reset complete. Fresh baseline loaded and encrypted.',
                });
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-full transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Ledger Data to Fresh Baseline</span>
          </button>
        </div>
      </section>

      {/* Financial Calculation & Integrity Verification Suite */}
      <section className="glossy-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#F95B1A]" />
              <h2 className="font-display text-base font-semibold text-zinc-900">
                Financial Engine &amp; Encryption Verification Tests
              </h2>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Runs automated checks on EMI math, XIRR APR convergence, AES-256-GCM encryption, encrypted backup round-trips, and Dec 2026 → Jan 2027 billing timeline.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunTests}
            disabled={runningTests}
            className="px-4 py-2 text-xs font-medium rounded-full glossy-btn-dark transition-colors cursor-pointer"
          >
            {runningTests ? 'Running Tests...' : 'Run Verification Suite'}
          </button>
        </div>

        {testResults && (
          <div className="border border-zinc-200 rounded-xl divide-y divide-zinc-100 overflow-hidden">
            {testResults.map((t) => (
              <div
                key={t.id}
                className="px-4 py-3 flex items-start justify-between gap-4 text-xs bg-white"
              >
                <div>
                  <div className="font-medium text-zinc-900">{t.name}</div>
                  <div className="text-zinc-500 mt-0.5 font-mono text-[11px]">
                    {t.details}
                  </div>
                </div>
                <span
                  className={`font-semibold shrink-0 ${
                    t.passed ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {t.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

import React, { useState } from 'react';
import { X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { BankAccount, FamilyMember, PaymentObligation } from '../../types/finance';
import { formatDateDisplay, formatINRPrecise, round2 } from '../../utils/calculations';

interface PaymentConfirmModalProps {
  obligation: PaymentObligation;
  bankAccounts: BankAccount[];
  familyMembers: FamilyMember[];
  onClose: () => void;
  onConfirm: (payload: {
    obligationId: string;
    amount: number;
    paymentDate: string;
    sourceBankAccountId: string | null;
    sourceBankAccountLabel: string;
    notes: string;
    isCustomAmount: boolean;
    submissionToken: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const PaymentConfirmModal: React.FC<PaymentConfirmModalProps> = ({
  obligation,
  bankAccounts,
  familyMembers,
  onClose,
  onConfirm,
}) => {
  const remainingDue = Math.max(
    0,
    round2(obligation.expectedAmount - obligation.actualPaidAmount)
  );
  const isCard = obligation.instrumentType === 'credit_card';

  const [paymentMode, setPaymentMode] = useState<'full' | 'custom'>('full');
  const [customAmount, setCustomAmount] = useState<string>(String(remainingDue));
  const [paymentDate, setPaymentDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [selectedBankId, setSelectedBankId] = useState<string>(
    obligation.expectedBankAccountId || ''
  );
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submissionToken] = useState<string>(
    () => `pay_${obligation.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  const holder = familyMembers.find((m) => m.id === obligation.holderId);
  const selectedBank = bankAccounts.find((b) => b.id === selectedBankId);

  const finalAmount =
    paymentMode === 'full' ? remainingDue : Number(customAmount || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
      setError('Please enter a valid payment amount greater than ₹0.');
      return;
    }
    if (!paymentDate) {
      setError('Please select the actual payment date.');
      return;
    }

    setSubmitting(true);
    const bankLabel = selectedBank
      ? `${selectedBank.bankName} · ${selectedBank.nickname || selectedBank.accountType}${selectedBank.lastFour ? ` (••${selectedBank.lastFour})` : ''}`
      : 'Manual / Unlinked Account';

    const res = await onConfirm({
      obligationId: obligation.id,
      amount: round2(finalAmount),
      paymentDate,
      sourceBankAccountId: selectedBank ? selectedBank.id : null,
      sourceBankAccountLabel: bankLabel,
      notes,
      isCustomAmount: paymentMode === 'custom',
      submissionToken,
    });

    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Could not confirm payment.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-payment-title"
        className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div>
            <h2
              id="confirm-payment-title"
              className="font-display text-base font-semibold text-zinc-900"
            >
              Confirm Payment
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {obligation.paymentName} · {holder ? holder.name : 'Unassigned'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4 bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 text-xs">
            <div>
              <div className="text-zinc-500">Expected Full Amount</div>
              <div className="font-mono font-semibold text-zinc-900 text-sm tabular-nums mt-0.5">
                {formatINRPrecise(obligation.expectedAmount)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">Remaining Due</div>
              <div className="font-mono font-semibold text-[#F95B1A] text-sm tabular-nums mt-0.5">
                {formatINRPrecise(remainingDue)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">Due Date</div>
              <div className="font-medium text-zinc-800 mt-0.5">
                {formatDateDisplay(obligation.dueDate)}
              </div>
            </div>
            {isCard && obligation.minimumDueReference !== null && (
              <div>
                <div className="text-zinc-500">Minimum Due (Ref. Only)</div>
                <div className="font-mono text-zinc-600 tabular-nums mt-0.5">
                  {formatINRPrecise(obligation.minimumDueReference)}
                </div>
              </div>
            )}
          </div>

          {isCard && (
            <div>
              <span className="block text-xs font-medium text-zinc-700 mb-2">
                Credit Card Payment Option
              </span>
              <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 rounded-full">
                <button
                  type="button"
                  onClick={() => setPaymentMode('full')}
                  className={`py-2 px-3 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                    paymentMode === 'full'
                      ? 'bg-[#18181B] text-white shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Full Statement ({formatINRPrecise(remainingDue)})
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode('custom')}
                  className={`py-2 px-3 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                    paymentMode === 'custom'
                      ? 'bg-[#18181B] text-white shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Custom Amount
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="pay-amount-input"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Actual Payment Amount (₹)
              </label>
              <input
                id="pay-amount-input"
                type="number"
                step="0.01"
                min="0.01"
                disabled={isCard && paymentMode === 'full'}
                value={paymentMode === 'full' ? remainingDue : customAmount}
                onChange={(e) => {
                  setPaymentMode('custom');
                  setCustomAmount(e.target.value);
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900 disabled:bg-zinc-100 disabled:text-zinc-700"
              />
            </div>

            <div>
              <label
                htmlFor="pay-date-input"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Actual Payment Date
              </label>
              <input
                id="pay-date-input"
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="pay-bank-select"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Source Bank Account
            </label>
            <select
              id="pay-bank-select"
              value={selectedBankId}
              onChange={(e) => setSelectedBankId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900 bg-white"
            >
              <option value="">Select bank account (or record unlinked)</option>
              {bankAccounts.map((acct) => {
                const owner = familyMembers.find((m) => m.id === acct.holderId);
                return (
                  <option key={acct.id} value={acct.id}>
                    {acct.bankName} — {acct.nickname || acct.accountType}
                    {acct.lastFour ? ` ••${acct.lastFour}` : ''} (
                    {owner ? owner.shortCode : ''})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label
              htmlFor="pay-notes-input"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Notes / Reference Number (Optional)
            </label>
            <input
              id="pay-notes-input"
              type="text"
              placeholder="e.g., NEFT / UPI Ref, Cred, NetBanking"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-full glossy-btn-light"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full glossy-btn-dark disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : 'Confirm Payment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

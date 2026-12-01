import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, X } from 'lucide-react';
import { FamilyMember, PaymentObligation } from '../../types/finance';
import {
  formatDateDisplay,
  formatINRPrecise,
  formatPeriodLabel,
  round2,
} from '../../utils/calculations';
import { StatusLabel } from '../StatusLabel';

interface PaidAllModalProps {
  billingMonth: string;
  obligations: PaymentObligation[];
  familyMembers: FamilyMember[];
  onClose: () => void;
  onConfirmCloseMonth: (params: {
    overrideUnpaid: boolean;
    overrideReason: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const PaidAllModal: React.FC<PaidAllModalProps> = ({
  billingMonth,
  obligations,
  familyMembers,
  onClose,
  onConfirmCloseMonth,
}) => {
  const activeObs = obligations.filter((o) => o.status !== 'Cancelled');
  const paidObs = activeObs.filter((o) => o.status === 'Paid');
  const unpaidObs = activeObs.filter((o) => o.status !== 'Paid');

  const totalExpected = round2(activeObs.reduce((s, o) => s + o.expectedAmount, 0));
  const totalActualPaid = round2(activeObs.reduce((s, o) => s + o.actualPaidAmount, 0));
  const totalOutstanding = round2(Math.max(0, totalExpected - totalActualPaid));

  const [reviewed, setReviewed] = useState(false);
  const [overrideUnpaid, setOverrideUnpaid] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!reviewed) {
      setError('Please check the manual review confirmation box before closing the month.');
      return;
    }

    setSubmitting(true);
    const res = await onConfirmCloseMonth({
      overrideUnpaid,
      overrideReason,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Could not close monthly cycle.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="paid-all-title"
        className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div>
            <h2
              id="paid-all-title"
              className="font-display text-lg font-semibold text-zinc-900"
            >
              Verify & Close Month — {formatPeriodLabel(billingMonth)}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Manual Paid All verification: review every obligation below before saving the historical monthly snapshot.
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 clean-scroll">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="text-[11px] text-zinc-500">Total Expected</div>
              <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums mt-0.5">
                {formatINRPrecise(totalExpected)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="text-[11px] text-zinc-500">Total Confirmed Paid</div>
              <div className="font-mono text-sm font-semibold text-emerald-700 tabular-nums mt-0.5">
                {formatINRPrecise(totalActualPaid)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="text-[11px] text-zinc-500">Outstanding</div>
              <div className="font-mono text-sm font-semibold text-red-600 tabular-nums mt-0.5">
                {formatINRPrecise(totalOutstanding)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="text-[11px] text-zinc-500">Completed</div>
              <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums mt-0.5">
                {paidObs.length}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="text-[11px] text-zinc-500">Pending / Overdue</div>
              <div className="font-mono text-sm font-semibold text-[#F95B1A] tabular-nums mt-0.5">
                {unpaidObs.length}
              </div>
            </div>
          </div>

          {unpaidObs.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    {unpaidObs.length} obligation(s) remain unpaid or partially paid
                  </div>
                  <p className="mt-0.5 text-amber-800">
                    Paid All never automatically marks unpaid bills or EMIs as paid. Close this dialog and mark individual payments as Paid first, or explicitly authorize an override below.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="border border-zinc-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Payment</th>
                  <th className="py-2.5 px-3 font-medium">Owner</th>
                  <th className="py-2.5 px-3 font-medium">Due Date</th>
                  <th className="py-2.5 px-3 font-medium text-right">Expected</th>
                  <th className="py-2.5 px-3 font-medium text-right">Paid</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {activeObs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-zinc-500">
                      No payment obligations recorded for {formatPeriodLabel(billingMonth)}.
                    </td>
                  </tr>
                ) : (
                  activeObs.map((ob) => {
                    const holder = familyMembers.find((m) => m.id === ob.holderId);
                    return (
                      <tr key={ob.id} className="hover:bg-zinc-50">
                        <td className="py-2.5 px-3 font-medium text-zinc-900">
                          {ob.paymentName}
                        </td>
                        <td className="py-2.5 px-3 text-zinc-600">
                          {holder ? holder.shortCode : 'Unassigned'}
                        </td>
                        <td className="py-2.5 px-3 text-zinc-600 tabular-nums">
                          {formatDateDisplay(ob.dueDate)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-900">
                          {formatINRPrecise(ob.expectedAmount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-900">
                          {formatINRPrecise(ob.actualPaidAmount)}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusLabel status={ob.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {unpaidObs.length > 0 && (
            <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 space-y-3">
              <label className="flex items-start gap-2.5 text-xs text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overrideUnpaid}
                  onChange={(e) => setOverrideUnpaid(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-300 text-[#F95B1A] focus:ring-[#F95B1A]"
                />
                <span>
                  <strong>Explicit Override:</strong> Close {formatPeriodLabel(billingMonth)} snapshot even though unpaid obligations remain (unpaid items will stay marked Pending/Overdue, not Paid).
                </span>
              </label>

              {overrideUnpaid && (
                <div>
                  <label
                    htmlFor="override-reason"
                    className="block text-xs font-medium text-zinc-700 mb-1"
                  >
                    Override Explanation (Required)
                  </label>
                  <input
                    id="override-reason"
                    type="text"
                    placeholder="e.g., Disputed charge on card, deferred to next month"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900 bg-white"
                  />
                </div>
              )}
            </div>
          )}

          <label className="flex items-start gap-2.5 text-xs text-zinc-800 cursor-pointer">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
              className="mt-0.5 rounded border-zinc-300 text-[#F95B1A] focus:ring-[#F95B1A]"
            />
            <span>
              I have manually reviewed all payment obligations above and confirm saving the verified monthly snapshot for{' '}
              <strong>{formatPeriodLabel(billingMonth)}</strong>.
            </span>
          </label>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-full glossy-btn-light"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (unpaidObs.length > 0 && !overrideUnpaid)}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full glossy-btn-dark disabled:opacity-50"
            >
              {unpaidObs.length === 0 ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>{submitting ? 'Closing Month...' : 'Confirm & Save Monthly Snapshot'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

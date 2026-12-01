import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Upload,
  X,
} from 'lucide-react';
import {
  BankAccount,
  CreditCard,
  FamilyMember,
  MonthlyStatement,
  PdfDocumentRecord,
} from '../../types/finance';
import {
  addMonthsToPeriod,
  buildDateInPeriod,
  formatPeriodLabel,
  round2,
} from '../../utils/calculations';
import {
  extractCardStatementFields,
  readPdfLocally,
} from '../../utils/pdfParser';

interface PdfStatementModalProps {
  card: CreditCard;
  activePeriod: string;
  bankAccounts: BankAccount[];
  familyMembers: FamilyMember[];
  onClose: () => void;
  onSaveStatement: (params: {
    statement: MonthlyStatement;
    pdfDocument: PdfDocumentRecord | null;
    rewardSourceLabel: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const PdfStatementModal: React.FC<PdfStatementModalProps> = ({
  card,
  activePeriod,
  bankAccounts,
  familyMembers,
  onClose,
  onSaveStatement,
}) => {
  const defaultGenDay = card.statementGenDay || 1;
  const defaultDueDay = card.paymentDueDay || 20;

  const defaultDuePeriod =
    defaultDueDay < defaultGenDay
      ? addMonthsToPeriod(activePeriod, 1)
      : activePeriod;

  const [periodKey, setPeriodKey] = useState<string>(activePeriod);
  const [statementDate, setStatementDate] = useState<string>(
    buildDateInPeriod(activePeriod, defaultGenDay)
  );
  const [dueDate, setDueDate] = useState<string>(
    buildDateInPeriod(defaultDuePeriod, defaultDueDay)
  );
  const [totalStatementAmount, setTotalStatementAmount] = useState<string>('');
  const [totalOutstandingAmount, setTotalOutstandingAmount] = useState<string>('');
  const [minimumAmountDue, setMinimumAmountDue] = useState<string>('');
  const [previousBalance, setPreviousBalance] = useState<string>('');
  const [newTransactionsAmount, setNewTransactionsAmount] = useState<string>('');
  const [paymentsAndCredits, setPaymentsAndCredits] = useState<string>('');

  const [availableRewardPoints, setAvailableRewardPoints] = useState<string>(
    card.rewardPointsBalance !== null ? String(card.rewardPointsBalance) : ''
  );
  const [rewardPointsEarned, setRewardPointsEarned] = useState<string>('');
  const [redeemedPoints, setRedeemedPoints] = useState<string>('');
  const [expiringPoints, setExpiringPoints] = useState<string>('');
  const [rewardExpiryDate, setRewardExpiryDate] = useState<string>('');
  const [rewardExpiryDisclosed, setRewardExpiryDisclosed] = useState<boolean>(false);

  const [expectedBankAccountId, setExpectedBankAccountId] = useState<string>(
    card.defaultPaymentBankId || ''
  );

  const [parsing, setParsing] = useState(false);
  const [parseStatus, setParseStatus] = useState<string>('');
  const [confidenceNotes, setConfidenceNotes] = useState<string[]>([]);
  const [rawExtractedText, setRawExtractedText] = useState<string>('');
  const [uploadedPdfDoc, setUploadedPdfDoc] = useState<PdfDocumentRecord | null>(null);
  const [showRawText, setShowRawText] = useState(false);
  const [verifiedChecked, setVerifiedChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const holder = familyMembers.find((m) => m.id === card.holderId);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setParsing(true);
    setConfidenceNotes([]);

    try {
      const pdfResult = await readPdfLocally(file, setParseStatus);
      const extracted = extractCardStatementFields(pdfResult.text, pdfResult.method);

      const docId = `pdf_cc_${card.id}_${Date.now()}`;
      setUploadedPdfDoc({
        id: docId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/pdf',
        docType: 'cc_statement',
        relatedId: card.id,
        uploadedAt: new Date().toISOString(),
        dataBase64: pdfResult.base64Data,
        extractedTextSample: pdfResult.text.slice(0, 4000),
        extractionMethod: pdfResult.method,
      });

      if (extracted.statementPeriodKey) {
        setPeriodKey(extracted.statementPeriodKey);
      }
      if (extracted.statementDate) setStatementDate(extracted.statementDate);
      if (extracted.paymentDueDate) setDueDate(extracted.paymentDueDate);
      if (extracted.totalStatementAmount !== null) {
        setTotalStatementAmount(String(extracted.totalStatementAmount));
      }
      if (extracted.totalOutstandingAmount !== null) {
        setTotalOutstandingAmount(String(extracted.totalOutstandingAmount));
      }
      if (extracted.minimumAmountDue !== null) {
        setMinimumAmountDue(String(extracted.minimumAmountDue));
      }
      if (extracted.previousBalance !== null) {
        setPreviousBalance(String(extracted.previousBalance));
      }
      if (extracted.newTransactionsAmount !== null) {
        setNewTransactionsAmount(String(extracted.newTransactionsAmount));
      }
      if (extracted.paymentsAndCredits !== null) {
        setPaymentsAndCredits(String(extracted.paymentsAndCredits));
      }
      if (extracted.availableRewardPoints !== null) {
        setAvailableRewardPoints(String(extracted.availableRewardPoints));
      }
      if (extracted.rewardPointsEarned !== null) {
        setRewardPointsEarned(String(extracted.rewardPointsEarned));
      }
      if (extracted.redeemedPoints !== null) {
        setRedeemedPoints(String(extracted.redeemedPoints));
      }
      if (extracted.expiringPoints !== null) {
        setExpiringPoints(String(extracted.expiringPoints));
      }
      if (extracted.rewardExpiryDate) {
        setRewardExpiryDate(extracted.rewardExpiryDate);
      }
      setRewardExpiryDisclosed(extracted.rewardExpiryDisclosed);

      const notes = [...extracted.confidenceNotes];
      if (extracted.lastFour && card.lastFour && extracted.lastFour !== card.lastFour) {
        notes.unshift(
          `Warning: PDF detected card ending ••${extracted.lastFour}, which differs from selected card ••${card.lastFour}. Please verify card identity.`
        );
      }
      setConfidenceNotes(notes);
      setRawExtractedText(extracted.rawText);
      setParseStatus(
        `Parsed ${pdfResult.pageCount} page(s) locally via ${pdfResult.method === 'ocr' ? 'OCR fallback' : 'PDF.js'}. Please review & confirm.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `PDF parsing error: ${err.message}`
          : 'Could not read PDF file.'
      );
      setParseStatus('');
    } finally {
      setParsing(false);
    }
  };

  const toNumOrNull = (val: string): number | null => {
    if (!val.trim()) return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? round2(n) : null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const stmtAmt = toNumOrNull(totalStatementAmount);
    if (stmtAmt === null || stmtAmt < 0) {
      setError('Please enter a valid Total Statement Amount (₹0 or greater).');
      return;
    }
    if (!periodKey || !/^\d{4}-\d{2}$/.test(periodKey)) {
      setError('Please select a valid Statement Billing Period (YYYY-MM).');
      return;
    }
    if (!dueDate) {
      setError('Please enter the Payment Due Date.');
      return;
    }
    if (!verifiedChecked) {
      setError('Please confirm you have verified the statement amount, due date, and card identity.');
      return;
    }

    setSaving(true);
    const statementId = `stmt_${card.id}_${periodKey}`;
    const statement: MonthlyStatement = {
      id: statementId,
      cardId: card.id,
      holderId: card.holderId,
      statementPeriodKey: periodKey,
      statementPeriodLabel: formatPeriodLabel(periodKey),
      statementDate: statementDate || buildDateInPeriod(periodKey, defaultGenDay),
      dueDate,
      previousBalance: toNumOrNull(previousBalance),
      newTransactionsAmount: toNumOrNull(newTransactionsAmount),
      paymentsAndCredits: toNumOrNull(paymentsAndCredits),
      totalStatementAmount: stmtAmt,
      totalOutstandingAmount: toNumOrNull(totalOutstandingAmount) ?? stmtAmt,
      minimumAmountDue: toNumOrNull(minimumAmountDue),
      rewardPointsEarned: toNumOrNull(rewardPointsEarned),
      availableRewardPoints: toNumOrNull(availableRewardPoints),
      redeemedPoints: toNumOrNull(redeemedPoints),
      expiringPoints: toNumOrNull(expiringPoints),
      rewardExpiryDate: rewardExpiryDisclosed && rewardExpiryDate ? rewardExpiryDate : null,
      rewardExpiryDisclosed,
      expectedBankAccountId: expectedBankAccountId || null,
      pdfDocumentId: uploadedPdfDoc ? uploadedPdfDoc.id : null,
      verified: true,
      createdAt: new Date().toISOString(),
    };

    const res = await onSaveStatement({
      statement,
      pdfDocument: uploadedPdfDoc,
      rewardSourceLabel: uploadedPdfDoc
        ? `PDF: ${uploadedPdfDoc.fileName}`
        : `Manual Statement (${formatPeriodLabel(periodKey)})`,
    });

    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Could not save statement.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stmt-modal-title"
        className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div>
            <h2
              id="stmt-modal-title"
              className="font-display text-lg font-semibold text-zinc-900"
            >
              Add / Upload Credit Card Statement
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {card.cardName} ({card.bankName}) · Owner: {holder ? holder.name : 'Unassigned'}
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
          <div className="border border-dashed border-zinc-300 rounded-2xl p-4 bg-zinc-50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-[#FFF3ED] text-[#F95B1A] shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-medium text-zinc-900">
                    Upload Statement PDF (100% Local PDF.js + OCR Fallback)
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    Documents stay strictly in your browser&apos;s IndexedDB and are never sent to external servers.
                  </div>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full glossy-btn-dark cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-4 h-4" />
                <span>{parsing ? 'Reading PDF...' : 'Choose PDF'}</span>
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={parsing}
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {parseStatus && (
              <div className="mt-3 text-xs text-[#F95B1A] font-medium">{parseStatus}</div>
            )}

            {confidenceNotes.length > 0 && (
              <div className="mt-3 space-y-1 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                {confidenceNotes.map((note, idx) => (
                  <div key={idx}>• {note}</div>
                ))}
              </div>
            )}

            {rawExtractedText && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className="text-xs text-[#F95B1A] hover:underline font-medium"
                >
                  {showRawText ? 'Hide extracted PDF text' : 'Inspect extracted PDF text'}
                </button>
                {showRawText && (
                  <pre className="mt-2 max-h-36 overflow-auto bg-white border border-zinc-200 rounded-xl p-2.5 text-[11px] font-mono text-zinc-700 whitespace-pre-wrap">
                    {rawExtractedText}
                  </pre>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="stmt-period"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Billing Period (YYYY-MM)
              </label>
              <input
                id="stmt-period"
                type="month"
                required
                value={periodKey}
                onChange={(e) => {
                  const nextPeriod = e.target.value;
                  setPeriodKey(nextPeriod);
                  if (/^\d{4}-\d{2}$/.test(nextPeriod)) {
                    setStatementDate(buildDateInPeriod(nextPeriod, defaultGenDay));
                    const nextDuePeriod =
                      defaultDueDay < defaultGenDay
                        ? addMonthsToPeriod(nextPeriod, 1)
                        : nextPeriod;
                    setDueDate(buildDateInPeriod(nextDuePeriod, defaultDueDay));
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>

            <div>
              <label
                htmlFor="stmt-gen-date"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Statement Generation Date
              </label>
              <input
                id="stmt-gen-date"
                type="date"
                value={statementDate}
                onChange={(e) => setStatementDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>

            <div>
              <label
                htmlFor="stmt-due-date"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Payment Due Date *
              </label>
              <input
                id="stmt-due-date"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="stmt-total-amount"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Total Statement Amount (₹) *
              </label>
              <input
                id="stmt-total-amount"
                type="number"
                step="0.01"
                min="0"
                required
                placeholder="0.00"
                value={totalStatementAmount}
                onChange={(e) => setTotalStatementAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
              <span className="text-[11px] text-zinc-500">
                Used as default payment obligation.
              </span>
            </div>

            <div>
              <label
                htmlFor="stmt-outstanding"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Total Outstanding (₹, Optional)
              </label>
              <input
                id="stmt-outstanding"
                type="number"
                step="0.01"
                min="0"
                placeholder="Same as statement if blank"
                value={totalOutstandingAmount}
                onChange={(e) => setTotalOutstandingAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>

            <div>
              <label
                htmlFor="stmt-min-due"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Minimum Due (₹, Reference Only)
              </label>
              <input
                id="stmt-min-due"
                type="number"
                step="0.01"
                min="0"
                placeholder="Optional"
                value={minimumAmountDue}
                onChange={(e) => setMinimumAmountDue(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="stmt-prev-bal"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Previous Balance (₹)
              </label>
              <input
                id="stmt-prev-bal"
                type="number"
                step="0.01"
                min="0"
                placeholder="Optional"
                value={previousBalance}
                onChange={(e) => setPreviousBalance(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>

            <div>
              <label
                htmlFor="stmt-new-txns"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                New Spends / Debits (₹)
              </label>
              <input
                id="stmt-new-txns"
                type="number"
                step="0.01"
                min="0"
                placeholder="Optional"
                value={newTransactionsAmount}
                onChange={(e) => setNewTransactionsAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>

            <div>
              <label
                htmlFor="stmt-bank"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Expected Debit Bank Account
              </label>
              <select
                id="stmt-bank"
                value={expectedBankAccountId}
                onChange={(e) => setExpectedBankAccountId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900 bg-white"
              >
                <option value="">Unlinked / Choose at payment</option>
                {bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bankName} — {b.nickname || b.accountType}
                    {b.lastFour ? ` ••${b.lastFour}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-zinc-200 pt-4 space-y-3">
            <h3 className="font-display text-sm font-semibold text-zinc-900">
              Reward Points Summary (Optional)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-zinc-600 mb-1">Available Points</label>
                <input
                  type="number"
                  min="0"
                  placeholder="—"
                  value={availableRewardPoints}
                  onChange={(e) => setAvailableRewardPoints(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1">Earned This Cycle</label>
                <input
                  type="number"
                  min="0"
                  placeholder="—"
                  value={rewardPointsEarned}
                  onChange={(e) => setRewardPointsEarned(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1">Redeemed</label>
                <input
                  type="number"
                  min="0"
                  placeholder="—"
                  value={redeemedPoints}
                  onChange={(e) => setRedeemedPoints(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1">Expiring Points</label>
                <input
                  type="number"
                  min="0"
                  placeholder="—"
                  value={expiringPoints}
                  onChange={(e) => {
                    setExpiringPoints(e.target.value);
                    if (e.target.value) setRewardExpiryDisclosed(true);
                  }}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rewardExpiryDisclosed}
                  onChange={(e) => setRewardExpiryDisclosed(e.target.checked)}
                  className="rounded border-zinc-300 text-[#F95B1A]"
                />
                <span>Statement discloses reward points expiration date</span>
              </label>

              {rewardExpiryDisclosed && (
                <div className="flex items-center gap-2">
                  <label className="text-xs text-zinc-600">Expiry Date:</label>
                  <input
                    type="date"
                    value={rewardExpiryDate}
                    onChange={(e) => setRewardExpiryDate(e.target.value)}
                    className="px-2.5 py-1 text-xs border border-zinc-300 rounded-xl"
                  />
                </div>
              )}
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 cursor-pointer">
            <input
              type="checkbox"
              checked={verifiedChecked}
              onChange={(e) => setVerifiedChecked(e.target.checked)}
              className="mt-0.5 rounded border-zinc-300 text-[#F95B1A]"
            />
            <span>
              I confirm that the card identity (<strong>{card.cardName}</strong>), billing period, total statement amount, and due date have been verified.
            </span>
          </label>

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
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full glossy-btn-dark disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Verify & Create Monthly Bill'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

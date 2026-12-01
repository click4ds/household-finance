import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Upload,
  X,
} from 'lucide-react';
import {
  BankAccount,
  FamilyMember,
  FamilyMemberId,
  PdfDocumentRecord,
  PersonalLoan,
} from '../../types/finance';
import {
  addMonthsToDate,
  analyzePersonalLoan,
  calculateReducingBalanceEMI,
  formatINRPrecise,
  generateLoanEmiSchedule,
} from '../../utils/calculations';
import { extractKfsLoanFields, readPdfLocally } from '../../utils/pdfParser';

interface KfsLoanModalProps {
  bankAccounts: BankAccount[];
  familyMembers: FamilyMember[];
  initialScope: FamilyMemberId | 'all';
  editingLoan?: PersonalLoan | null;
  onClose: () => void;
  onSaveLoan: (
    loan: PersonalLoan,
    kfsPdf: PdfDocumentRecord | null
  ) => Promise<void>;
}

export const KfsLoanModal: React.FC<KfsLoanModalProps> = ({
  bankAccounts,
  familyMembers,
  initialScope,
  editingLoan,
  onClose,
  onSaveLoan,
}) => {
  const defaultBorrower: FamilyMemberId =
    editingLoan?.borrowerId ?? (initialScope === 'all' ? 'ds' : initialScope);

  const [loanName, setLoanName] = useState(editingLoan?.loanName || '');
  const [lenderName, setLenderName] = useState(editingLoan?.lenderName || '');
  const [borrowerId, setBorrowerId] = useState<FamilyMemberId>(defaultBorrower);
  const [loanAccountRef, setLoanAccountRef] = useState(
    editingLoan?.loanAccountRef || ''
  );

  const [sanctionedAmount, setSanctionedAmount] = useState(
    editingLoan ? String(editingLoan.sanctionedAmount) : ''
  );
  const [netDisbursedAmount, setNetDisbursedAmount] = useState(
    editingLoan?.netDisbursedAmount !== null &&
      editingLoan?.netDisbursedAmount !== undefined
      ? String(editingLoan.netDisbursedAmount)
      : ''
  );
  const [commencementDate, setCommencementDate] = useState(
    editingLoan?.commencementDate || '2027-01-05'
  );
  const [firstEmiDate, setFirstEmiDate] = useState(
    editingLoan?.firstEmiDate || '2027-02-05'
  );
  const [tenureMonths, setTenureMonths] = useState(
    editingLoan ? String(editingLoan.tenureMonths) : '24'
  );
  const [totalEmis, setTotalEmis] = useState(
    editingLoan ? String(editingLoan.totalEmis) : '24'
  );
  const [emisAlreadyPaidBeforeApp, setEmisAlreadyPaidBeforeApp] = useState(
    editingLoan ? String(editingLoan.emisAlreadyPaidBeforeApp) : '0'
  );
  const [emiDueDay, setEmiDueDay] = useState(
    editingLoan ? String(editingLoan.emiDueDay) : '5'
  );
  const [interestRateAnnual, setInterestRateAnnual] = useState(
    editingLoan?.interestRateAnnual !== null &&
      editingLoan?.interestRateAnnual !== undefined
      ? String(editingLoan.interestRateAnnual)
      : ''
  );
  const [interestMethod, setInterestMethod] = useState<
    PersonalLoan['interestMethod']
  >(editingLoan?.interestMethod || 'reducing');
  const [emiAmount, setEmiAmount] = useState(
    editingLoan ? String(editingLoan.emiAmount) : ''
  );
  const [disclosedApr, setDisclosedApr] = useState(
    editingLoan?.disclosedApr !== null && editingLoan?.disclosedApr !== undefined
      ? String(editingLoan.disclosedApr)
      : ''
  );

  const [processingFee, setProcessingFee] = useState(
    editingLoan ? String(editingLoan.processingFee) : '0'
  );
  const [gstTaxes, setGstTaxes] = useState(
    editingLoan ? String(editingLoan.gstTaxes) : '0'
  );
  const [insuranceCharges, setInsuranceCharges] = useState(
    editingLoan ? String(editingLoan.insuranceCharges) : '0'
  );
  const [otherMandatoryCharges, setOtherMandatoryCharges] = useState(
    editingLoan ? String(editingLoan.otherMandatoryCharges) : '0'
  );
  const [feesDeductedFromDisbursement, setFeesDeductedFromDisbursement] =
    useState<boolean>(editingLoan?.feesDeductedFromDisbursement ?? true);

  const [penalCharges, setPenalCharges] = useState(
    editingLoan?.penalCharges || ''
  );
  const [prepaymentCharges, setPrepaymentCharges] = useState(
    editingLoan?.prepaymentCharges || ''
  );
  const [linkedBankAccountId, setLinkedBankAccountId] = useState(
    editingLoan?.linkedBankAccountId || ''
  );
  const [notes, setNotes] = useState(editingLoan?.notes || '');

  const [parsing, setParsing] = useState(false);
  const [parseStatus, setParseStatus] = useState('');
  const [confidenceNotes, setConfidenceNotes] = useState<string[]>([]);
  const [rawText, setRawText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [uploadedKfsPdf, setUploadedKfsPdf] =
    useState<PdfDocumentRecord | null>(null);
  const [verifiedChecked, setVerifiedChecked] = useState(Boolean(editingLoan));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loanId = useMemo(
    () => editingLoan?.id ?? `loan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    [editingLoan]
  );

  const handleKfsUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setParsing(true);
    setConfidenceNotes([]);

    try {
      const pdfResult = await readPdfLocally(file, setParseStatus);
      const extracted = extractKfsLoanFields(pdfResult.text, pdfResult.method);

      const docId = `pdf_kfs_${loanId}_${Date.now()}`;
      setUploadedKfsPdf({
        id: docId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/pdf',
        docType: 'loan_kfs',
        relatedId: loanId,
        uploadedAt: new Date().toISOString(),
        dataBase64: pdfResult.base64Data,
        extractedTextSample: pdfResult.text.slice(0, 5000),
        extractionMethod: pdfResult.method,
      });

      if (extracted.lenderName) {
        setLenderName(extracted.lenderName);
        if (!loanName) setLoanName(`${extracted.lenderName} Personal Loan`);
      }
      if (extracted.loanAccountRef) setLoanAccountRef(extracted.loanAccountRef);
      if (extracted.sanctionedAmount !== null) {
        setSanctionedAmount(String(extracted.sanctionedAmount));
      }
      if (extracted.netDisbursedAmount !== null) {
        setNetDisbursedAmount(String(extracted.netDisbursedAmount));
      }
      if (extracted.tenureMonths !== null) {
        setTenureMonths(String(extracted.tenureMonths));
      }
      if (extracted.totalEmis !== null) {
        setTotalEmis(String(extracted.totalEmis));
      }
      if (extracted.emiAmount !== null) {
        setEmiAmount(String(extracted.emiAmount));
      }
      if (extracted.interestRateAnnual !== null) {
        setInterestRateAnnual(String(extracted.interestRateAnnual));
      }
      if (extracted.interestMethod !== 'unknown') {
        setInterestMethod(extracted.interestMethod);
      }
      if (extracted.disclosedApr !== null) {
        setDisclosedApr(String(extracted.disclosedApr));
      }
      if (extracted.processingFee !== null) {
        setProcessingFee(String(extracted.processingFee));
      }
      if (extracted.gstTaxes !== null) {
        setGstTaxes(String(extracted.gstTaxes));
      }
      if (extracted.insuranceCharges !== null) {
        setInsuranceCharges(String(extracted.insuranceCharges));
      }
      if (extracted.otherMandatoryCharges !== null) {
        setOtherMandatoryCharges(String(extracted.otherMandatoryCharges));
      }
      if (extracted.commencementDate) {
        setCommencementDate(extracted.commencementDate);
      }
      if (extracted.firstEmiDate) {
        setFirstEmiDate(extracted.firstEmiDate);
        const day = Number(extracted.firstEmiDate.split('-')[2]);
        if (day) setEmiDueDay(String(day));
      }
      if (extracted.penalCharges) setPenalCharges(extracted.penalCharges);
      if (extracted.prepaymentCharges) {
        setPrepaymentCharges(extracted.prepaymentCharges);
      }

      setConfidenceNotes(extracted.confidenceNotes);
      setRawText(extracted.rawText);
      setParseStatus(
        `Extracted KFS from ${pdfResult.pageCount} page(s) locally via ${pdfResult.method === 'ocr' ? 'OCR fallback' : 'PDF.js'}. Review all fields before saving.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `KFS PDF parsing failed: ${err.message}`
          : 'Could not read KFS PDF.'
      );
      setParseStatus('');
    } finally {
      setParsing(false);
    }
  };

  const handleCalculateEmiHelper = () => {
    const p = Number(sanctionedAmount);
    const r = Number(interestRateAnnual);
    const n = Number(totalEmis || tenureMonths);
    if (p > 0 && r >= 0 && n > 0) {
      setEmiAmount(String(calculateReducingBalanceEMI(p, r, n)));
    }
  };

  const livePreview = useMemo(() => {
    const p = Number(sanctionedAmount);
    const emi = Number(emiAmount);
    const n = Number(totalEmis || tenureMonths);
    if (!p || !emi || !n || !firstEmiDate || !commencementDate) return null;

    const previewLoan: PersonalLoan = {
      id: loanId,
      loanName: loanName || 'Preview',
      lenderName: lenderName || 'Lender',
      borrowerId,
      loanAccountRef,
      sanctionedAmount: p,
      netDisbursedAmount: netDisbursedAmount.trim()
        ? Number(netDisbursedAmount)
        : null,
      commencementDate,
      firstEmiDate,
      finalEmiDate: addMonthsToDate(firstEmiDate, n - 1, Number(emiDueDay) || 5),
      maturityDate: addMonthsToDate(firstEmiDate, n - 1, Number(emiDueDay) || 5),
      tenureMonths: Number(tenureMonths) || n,
      totalEmis: n,
      emisAlreadyPaidBeforeApp: Number(emisAlreadyPaidBeforeApp) || 0,
      emiAmount: emi,
      emiDueDay: Number(emiDueDay) || 5,
      repaymentFrequency: 'Monthly',
      interestRateAnnual: interestRateAnnual.trim()
        ? Number(interestRateAnnual)
        : null,
      interestMethod,
      disclosedApr: disclosedApr.trim() ? Number(disclosedApr) : null,
      calculatedApr: null,
      aprStatusMessage: '',
      processingFee: Number(processingFee) || 0,
      gstTaxes: Number(gstTaxes) || 0,
      insuranceCharges: Number(insuranceCharges) || 0,
      otherMandatoryCharges: Number(otherMandatoryCharges) || 0,
      feesDeductedFromDisbursement,
      totalRepaymentAmount: null,
      penalCharges,
      prepaymentCharges,
      linkedBankAccountId: linkedBankAccountId || null,
      kfsDocumentId: null,
      notes,
      createdAt: '',
      updatedAt: '',
    };
    const sched = generateLoanEmiSchedule(previewLoan);
    return analyzePersonalLoan(previewLoan, sched);
  }, [
    loanId,
    loanName,
    lenderName,
    borrowerId,
    loanAccountRef,
    sanctionedAmount,
    netDisbursedAmount,
    commencementDate,
    firstEmiDate,
    tenureMonths,
    totalEmis,
    emisAlreadyPaidBeforeApp,
    emiAmount,
    emiDueDay,
    interestRateAnnual,
    interestMethod,
    disclosedApr,
    processingFee,
    gstTaxes,
    insuranceCharges,
    otherMandatoryCharges,
    feesDeductedFromDisbursement,
    penalCharges,
    prepaymentCharges,
    linkedBankAccountId,
    notes,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const p = Number(sanctionedAmount);
    const emi = Number(emiAmount);
    const n = Number(totalEmis || tenureMonths);
    const tMonths = Number(tenureMonths || n);
    const paidBefore = Number(emisAlreadyPaidBeforeApp) || 0;

    if (!loanName.trim() || !lenderName.trim()) {
      setError('Please enter both Loan Name and Lending Institution.');
      return;
    }
    if (!Number.isFinite(p) || p <= 0) {
      setError('Sanctioned Loan Amount must be greater than ₹0.');
      return;
    }
    if (!Number.isFinite(emi) || emi <= 0) {
      setError('EMI Amount must be greater than ₹0.');
      return;
    }
    if (!Number.isFinite(n) || n < 1) {
      setError('Number of EMIs must be at least 1.');
      return;
    }
    if (paidBefore < 0 || paidBefore > n) {
      setError('EMIs already paid must be between 0 and total EMIs.');
      return;
    }
    if (!commencementDate || !firstEmiDate) {
      setError('Please enter both Commencement Date and First EMI Date.');
      return;
    }
    if (!verifiedChecked) {
      setError('Please confirm that you have verified all extracted/entered KFS loan details.');
      return;
    }

    const dueDayNum = Math.max(1, Math.min(31, Number(emiDueDay) || 5));
    const maturity = addMonthsToDate(firstEmiDate, n - 1, dueDayNum);

    const now = new Date().toISOString();
    const loanRecord: PersonalLoan = {
      id: loanId,
      loanName: loanName.trim(),
      lenderName: lenderName.trim(),
      borrowerId,
      loanAccountRef: loanAccountRef.trim(),
      sanctionedAmount: p,
      netDisbursedAmount: netDisbursedAmount.trim()
        ? Number(netDisbursedAmount)
        : null,
      commencementDate,
      firstEmiDate,
      finalEmiDate: maturity,
      maturityDate: maturity,
      tenureMonths: tMonths,
      totalEmis: n,
      emisAlreadyPaidBeforeApp: paidBefore,
      emiAmount: emi,
      emiDueDay: dueDayNum,
      repaymentFrequency: 'Monthly',
      interestRateAnnual: interestRateAnnual.trim()
        ? Number(interestRateAnnual)
        : null,
      interestMethod,
      disclosedApr: disclosedApr.trim() ? Number(disclosedApr) : null,
      calculatedApr: livePreview?.calculatedApr ?? null,
      aprStatusMessage: livePreview?.aprExplanation ?? '',
      processingFee: Number(processingFee) || 0,
      gstTaxes: Number(gstTaxes) || 0,
      insuranceCharges: Number(insuranceCharges) || 0,
      otherMandatoryCharges: Number(otherMandatoryCharges) || 0,
      feesDeductedFromDisbursement,
      totalRepaymentAmount: livePreview?.totalAmountPayable ?? null,
      penalCharges: penalCharges.trim(),
      prepaymentCharges: prepaymentCharges.trim(),
      linkedBankAccountId: linkedBankAccountId || null,
      kfsDocumentId: uploadedKfsPdf?.id ?? editingLoan?.kfsDocumentId ?? null,
      notes: notes.trim(),
      createdAt: editingLoan?.createdAt ?? now,
      updatedAt: now,
    };

    setSaving(true);
    await onSaveLoan(loanRecord, uploadedKfsPdf);
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kfs-loan-title"
        className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div>
            <h2
              id="kfs-loan-title"
              className="font-display text-lg font-semibold text-zinc-900"
            >
              {editingLoan ? 'Edit Personal Loan' : 'Add Personal Loan & KFS Analysis'}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Upload your lender&apos;s Key Fact Statement (KFS) PDF or enter verified contractual terms to generate the EMI schedule and effective XIRR APR.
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 clean-scroll">
          <div className="border border-dashed border-zinc-300 rounded-2xl p-4 bg-zinc-50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-[#FFF3ED] text-[#F95B1A] shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-medium text-zinc-900">
                    Upload Key Fact Statement (KFS) PDF
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    Processed 100% locally using PDF.js with OCR fallback for scanned statements.
                  </div>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full glossy-btn-dark cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-4 h-4" />
                <span>{parsing ? 'Analyzing KFS...' : 'Upload KFS PDF'}</span>
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={parsing}
                  onChange={handleKfsUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {parseStatus && (
              <div className="mt-3 text-xs font-medium text-[#F95B1A]">{parseStatus}</div>
            )}

            {confidenceNotes.length > 0 && (
              <div className="mt-3 space-y-1 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                {confidenceNotes.map((n, i) => (
                  <div key={i}>• {n}</div>
                ))}
              </div>
            )}

            {rawText && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className="text-xs font-medium text-[#F95B1A] hover:underline"
                >
                  {showRawText ? 'Hide extracted KFS text' : 'Inspect extracted KFS text'}
                </button>
                {showRawText && (
                  <pre className="mt-2 max-h-36 overflow-auto bg-white border border-zinc-200 rounded-xl p-2.5 text-[11px] font-mono text-zinc-700 whitespace-pre-wrap">
                    {rawText}
                  </pre>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Loan Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., HDFC Personal Loan"
                value={loanName}
                onChange={(e) => setLoanName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Lending Institution *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., HDFC Bank"
                value={lenderName}
                onChange={(e) => setLenderName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Borrower (Family Member) *
              </label>
              <select
                value={borrowerId}
                onChange={(e) => setBorrowerId(e.target.value as FamilyMemberId)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900"
              >
                {familyMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.shortCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Loan Account Reference
              </label>
              <input
                type="text"
                placeholder="Optional ref / LAN"
                value={loanAccountRef}
                onChange={(e) => setLoanAccountRef(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Sanctioned Principal (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={sanctionedAmount}
                onChange={(e) => setSanctionedAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Net Disbursed Amount (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Required for exact APR"
                value={netDisbursedAmount}
                onChange={(e) => setNetDisbursedAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Interest Rate (% p.a.)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g., 11.50"
                value={interestRateAnnual}
                onChange={(e) => setInterestRateAnnual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Interest Method
              </label>
              <select
                value={interestMethod}
                onChange={(e) =>
                  setInterestMethod(e.target.value as PersonalLoan['interestMethod'])
                }
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white"
              >
                <option value="reducing">Reducing Balance</option>
                <option value="flat">Flat Rate</option>
                <option value="unknown">Not Disclosed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Total EMIs *
              </label>
              <input
                type="number"
                min="1"
                required
                value={totalEmis}
                onChange={(e) => {
                  setTotalEmis(e.target.value);
                  setTenureMonths(e.target.value);
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                EMIs Paid Prior to App
              </label>
              <input
                type="number"
                min="0"
                value={emisAlreadyPaidBeforeApp}
                onChange={(e) => setEmisAlreadyPaidBeforeApp(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-zinc-700">
                  Monthly EMI (₹) *
                </label>
                <button
                  type="button"
                  onClick={handleCalculateEmiHelper}
                  className="text-[11px] text-[#F95B1A] hover:underline font-medium"
                >
                  Auto-calc
                </button>
              </div>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={emiAmount}
                onChange={(e) => setEmiAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Commencement Date *
              </label>
              <input
                type="date"
                required
                value={commencementDate}
                onChange={(e) => setCommencementDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                First EMI Date *
              </label>
              <input
                type="date"
                required
                value={firstEmiDate}
                onChange={(e) => {
                  setFirstEmiDate(e.target.value);
                  const d = Number(e.target.value.split('-')[2]);
                  if (d) setEmiDueDay(String(d));
                }}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
              />
            </div>
          </div>

          <div className="border-t border-zinc-200 pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-zinc-900">
                Fees, Taxes, Insurance & Disclosed APR
              </h3>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={feesDeductedFromDisbursement}
                  onChange={(e) =>
                    setFeesDeductedFromDisbursement(e.target.checked)
                  }
                  className="rounded border-zinc-300 text-[#F95B1A]"
                />
                <span>Upfront fees/taxes were deducted from net disbursed amount</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs text-zinc-600 mb-1">
                  Processing Fee (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={processingFee}
                  onChange={(e) => setProcessingFee(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1">
                  GST / Taxes (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={gstTaxes}
                  onChange={(e) => setGstTaxes(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1">
                  Insurance (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={insuranceCharges}
                  onChange={(e) => setInsuranceCharges(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1">
                  Other Charges (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={otherMandatoryCharges}
                  onChange={(e) => setOtherMandatoryCharges(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1">
                  KFS Disclosed APR (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Optional"
                  value={disclosedApr}
                  onChange={(e) => setDisclosedApr(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Linked Debit Bank Account
                </label>
                <select
                  value={linkedBankAccountId}
                  onChange={(e) => setLinkedBankAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white"
                >
                  <option value="">Select debit bank account</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bankName} — {b.nickname || b.accountType}
                      {b.lastFour ? ` ••${b.lastFour}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Penal / Late Charges (KFS)
                </label>
                <input
                  type="text"
                  placeholder="Optional disclosure"
                  value={penalCharges}
                  onChange={(e) => setPenalCharges(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Prepayment / Foreclosure
                </label>
                <input
                  type="text"
                  placeholder="Optional disclosure"
                  value={prepaymentCharges}
                  onChange={(e) => setPrepaymentCharges(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                />
              </div>
            </div>
          </div>

          {livePreview && (
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-2">
              <div className="text-xs font-semibold text-zinc-800">
                Live KFS Cost & Effective XIRR APR Preview
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div>
                  <div className="text-zinc-500">Total Principal</div>
                  <div className="font-mono font-semibold text-zinc-900 tabular-nums">
                    {formatINRPrecise(livePreview.totalPrincipalRepayment)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Total Interest</div>
                  <div className="font-mono font-semibold text-zinc-900 tabular-nums">
                    {formatINRPrecise(livePreview.totalInterestPayable)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Fees & Taxes</div>
                  <div className="font-mono font-semibold text-zinc-900 tabular-nums">
                    {formatINRPrecise(livePreview.totalFeesAndTaxes)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Total Borrowing Cost</div>
                  <div className="font-mono font-semibold text-[#F95B1A] tabular-nums">
                    {formatINRPrecise(livePreview.totalBorrowingCost)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Calculated APR (XIRR)</div>
                  <div className="font-mono font-semibold text-[#F95B1A] tabular-nums">
                    {livePreview.calculatedApr !== null
                      ? `${livePreview.calculatedApr.toFixed(2)}% p.a.`
                      : 'Insufficient Data'}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-zinc-600">{livePreview.aprExplanation}</p>
            </div>
          )}

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 cursor-pointer">
            <input
              type="checkbox"
              checked={verifiedChecked}
              onChange={(e) => setVerifiedChecked(e.target.checked)}
              className="mt-0.5 rounded border-zinc-300 text-[#F95B1A]"
            />
            <span>
              I have reviewed and confirmed all loan amounts, dates, charges, and EMI figures before generating the repayment schedule.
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
              <span>
                {saving
                  ? 'Saving...'
                  : editingLoan
                  ? 'Update Loan & Schedule'
                  : 'Save Loan & Generate EMI Schedule'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

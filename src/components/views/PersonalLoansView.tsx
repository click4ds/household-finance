import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  Landmark,
  Plus,
} from 'lucide-react';
import {
  BankAccount,
  EmiScheduleItem,
  FamilyMember,
  PersonalLoan,
  ScopeFilter,
} from '../../types/finance';
import {
  analyzePersonalLoan,
  formatDateDisplay,
  formatINRPrecise,
  round2,
} from '../../utils/calculations';
import { StatusLabel } from '../StatusLabel';

interface PersonalLoansViewProps {
  activeScope: ScopeFilter;
  familyMembers: FamilyMember[];
  personalLoans: PersonalLoan[];
  emiSchedules: EmiScheduleItem[];
  bankAccounts: BankAccount[];
  onOpenAddLoan: () => void;
  onEditLoan: (loan: PersonalLoan) => void;
}

export const PersonalLoansView: React.FC<PersonalLoansViewProps> = ({
  activeScope,
  familyMembers,
  personalLoans,
  emiSchedules,
  bankAccounts,
  onOpenAddLoan,
  onEditLoan,
}) => {
  const scopedLoans = useMemo(
    () =>
      personalLoans.filter((l) =>
        activeScope === 'all' ? true : l.borrowerId === activeScope
      ),
    [personalLoans, activeScope]
  );

  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [showCashFlows, setShowCashFlows] = useState(false);

  const activeLoan = useMemo(() => {
    if (selectedLoanId) {
      const found = scopedLoans.find((l) => l.id === selectedLoanId);
      if (found) return found;
    }
    return scopedLoans[0] || null;
  }, [selectedLoanId, scopedLoans]);

  const activeSchedule = useMemo(() => {
    if (!activeLoan) return [];
    return emiSchedules
      .filter((e) => e.loanId === activeLoan.id)
      .sort((a, b) => a.installmentNumber - b.installmentNumber);
  }, [activeLoan, emiSchedules]);

  const activeAnalysis = useMemo(() => {
    if (!activeLoan) return null;
    return analyzePersonalLoan(activeLoan, activeSchedule);
  }, [activeLoan, activeSchedule]);

  if (scopedLoans.length === 0) {
    return (
      <div className="glossy-card rounded-2xl p-10 text-center max-w-2xl mx-auto my-6 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#FFF3ED] text-[#F95B1A] flex items-center justify-center mx-auto">
          <Landmark className="w-6 h-6" />
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-zinc-900">
            No Personal Loans Registered
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Upload a lender Key Fact Statement (KFS) PDF or enter your loan terms manually to generate the EMI schedule, interest & fee breakdown, and effective XIRR APR analysis.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddLoan}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-full glossy-btn-dark cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Personal Loan (Upload KFS)</span>
        </button>
      </div>
    );
  }

  const paidCount = activeSchedule.filter((e) => e.status === 'Paid').length;
  const totalCount = activeSchedule.length || activeLoan?.totalEmis || 1;
  const remainingCount = Math.max(0, totalCount - paidCount);
  const progressPct = Math.round((paidCount / totalCount) * 100);

  const firstUnpaid = activeSchedule.find((e) => e.status !== 'Paid');
  const outstandingPrincipal =
    firstUnpaid && firstUnpaid.openingPrincipal !== null
      ? firstUnpaid.openingPrincipal
      : paidCount === totalCount
      ? 0
      : activeLoan?.sanctionedAmount ?? 0;

  const linkedBank = bankAccounts.find(
    (b) => b.id === activeLoan?.linkedBankAccountId
  );
  const borrower = familyMembers.find((m) => m.id === activeLoan?.borrowerId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="lg:col-span-4 glossy-card rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-zinc-200 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-zinc-900">
            Registered Loans ({scopedLoans.length})
          </h2>
          <button
            type="button"
            onClick={onOpenAddLoan}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#F95B1A] hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Loan</span>
          </button>
        </div>

        <div className="divide-y divide-zinc-100">
          {scopedLoans.map((loan) => {
            const sched = emiSchedules.filter((e) => e.loanId === loan.id);
            const paid = sched.filter((e) => e.status === 'Paid').length;
            const total = sched.length || loan.totalEmis;
            const pct = Math.round((paid / total) * 100);
            const holder = familyMembers.find((m) => m.id === loan.borrowerId);
            const isSelected = activeLoan?.id === loan.id;

            return (
              <button
                key={loan.id}
                type="button"
                onClick={() => setSelectedLoanId(loan.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#FFF3ED]' : 'hover:bg-zinc-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900 truncate">
                      {loan.loanName}
                    </div>
                    <div className="text-xs text-zinc-500 mt-0.5 truncate">
                      {loan.lenderName} · {holder?.shortCode}
                    </div>
                  </div>
                  <div className="font-mono text-xs font-semibold text-zinc-900 tabular-nums shrink-0">
                    {formatINRPrecise(loan.emiAmount)}/m
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] text-zinc-600 mb-1">
                    <span>
                      {paid}/{total} EMIs paid
                    </span>
                    <span className="font-mono tabular-nums">{pct}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#F95B1A] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {activeLoan && activeAnalysis && (
        <section className="lg:col-span-8 space-y-5">
          <div className="glossy-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-zinc-900">
                  {activeLoan.loanName}
                </h2>
                <div className="text-xs text-zinc-500 mt-0.5">
                  {activeLoan.lenderName} · Borrower: {borrower?.name} ({borrower?.shortCode})
                  {activeLoan.loanAccountRef ? ` · Ref: ${activeLoan.loanAccountRef}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onEditLoan(activeLoan)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full glossy-btn-light cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Loan / KFS</span>
              </button>
            </div>

            <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-zinc-900">
                  Loan repayment progress: {progressPct}%
                </span>
                <span className="font-mono text-zinc-700 tabular-nums">
                  {paidCount} EMIs Paid · {remainingCount} Remaining EMIs
                </span>
              </div>
              <div className="w-full h-2.5 bg-zinc-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#F95B1A] rounded-full transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 pt-1">
                <span>
                  Debit Account:{' '}
                  {linkedBank
                    ? `${linkedBank.bankName} (${linkedBank.nickname || linkedBank.accountType})`
                    : 'Not linked'}
                </span>
                <span>Maturity Date: {formatDateDisplay(activeLoan.maturityDate)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-zinc-500">Original Sanctioned</div>
                <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums mt-0.5">
                  {formatINRPrecise(activeLoan.sanctionedAmount)}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">Outstanding Principal</div>
                <div className="font-mono text-sm font-semibold text-[#F95B1A] tabular-nums mt-0.5">
                  {formatINRPrecise(outstandingPrincipal)}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">Monthly EMI</div>
                <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums mt-0.5">
                  {formatINRPrecise(activeLoan.emiAmount)}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">Nominal Interest Rate</div>
                <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums mt-0.5">
                  {activeLoan.interestRateAnnual !== null
                    ? `${activeLoan.interestRateAnnual.toFixed(2)}% (${activeLoan.interestMethod})`
                    : 'Not disclosed'}
                </div>
              </div>
            </div>
          </div>

          <div className="glossy-card rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-900">
                  Loan Cost & Effective APR Analysis
                </h3>
                <p className="text-xs text-zinc-500">
                  Separates principal repayment from lender interest, taxes, and upfront borrowing costs.
                </p>
              </div>
              {activeLoan.kfsDocumentId && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#F95B1A]">
                  <FileText className="w-3.5 h-3.5" />
                  <span>KFS Attached</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="border border-zinc-200 rounded-xl divide-y divide-zinc-100 text-xs">
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-zinc-600">1. Sanctioned Principal</span>
                  <span className="font-mono font-medium text-zinc-900 tabular-nums">
                    {formatINRPrecise(activeAnalysis.sanctionedPrincipal)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-zinc-600">2. Net Disbursed Amount</span>
                  <span className="font-mono font-medium text-zinc-900 tabular-nums">
                    {activeAnalysis.netDisbursedAmount !== null
                      ? formatINRPrecise(activeAnalysis.netDisbursedAmount)
                      : 'Not disclosed'}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-zinc-600">3. Total EMI Payable ({totalCount} × EMI)</span>
                  <span className="font-mono font-medium text-zinc-900 tabular-nums">
                    {formatINRPrecise(activeAnalysis.totalEmiPayable)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-zinc-600">4. Principal Repayment Portion</span>
                  <span className="font-mono font-medium text-zinc-900 tabular-nums">
                    {formatINRPrecise(activeAnalysis.totalPrincipalRepayment)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-zinc-600">5. Total Interest Payable to Lender</span>
                  <span className="font-mono font-semibold text-amber-700 tabular-nums">
                    {formatINRPrecise(activeAnalysis.totalInterestPayable)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-zinc-600">6. Processing Fees</span>
                  <span className="font-mono text-zinc-800 tabular-nums">
                    {formatINRPrecise(activeAnalysis.processingFee)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-zinc-600">7. GST & Applicable Taxes</span>
                  <span className="font-mono text-zinc-800 tabular-nums">
                    {formatINRPrecise(activeAnalysis.gstTaxes)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-zinc-600">8. Insurance & Mandatory Charges</span>
                  <span className="font-mono text-zinc-800 tabular-nums">
                    {formatINRPrecise(
                      round2(
                        activeAnalysis.insuranceCharges +
                          activeAnalysis.otherMandatoryCharges
                      )
                    )}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5 bg-zinc-50">
                  <span className="font-semibold text-zinc-900">
                    9. Total Borrowing Cost (Interest + Fees + Taxes)
                  </span>
                  <span className="font-mono font-semibold text-red-700 tabular-nums">
                    {formatINRPrecise(activeAnalysis.totalBorrowingCost)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5 bg-zinc-50">
                  <span className="font-semibold text-zinc-900">
                    10. Total Amount Payable Over Tenure
                  </span>
                  <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                    {formatINRPrecise(activeAnalysis.totalAmountPayable)}
                  </span>
                </div>
              </div>

              <div className="border border-zinc-200 rounded-xl p-4 bg-zinc-50 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-zinc-900">
                    Effective APR Verification (XIRR Cash-Flow Method)
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white border border-zinc-200 rounded-xl p-3">
                      <div className="text-[11px] text-zinc-500">KFS Disclosed APR</div>
                      <div className="font-mono text-lg font-semibold text-zinc-900 tabular-nums mt-0.5">
                        {activeAnalysis.disclosedApr !== null
                          ? `${activeAnalysis.disclosedApr.toFixed(2)}%`
                          : 'Not disclosed'}
                      </div>
                    </div>
                    <div className="bg-white border border-zinc-200 rounded-xl p-3">
                      <div className="text-[11px] text-zinc-500">Calculated XIRR APR</div>
                      <div className="font-mono text-lg font-semibold text-[#F95B1A] tabular-nums mt-0.5">
                        {activeAnalysis.calculatedApr !== null
                          ? `${activeAnalysis.calculatedApr.toFixed(2)}%`
                          : 'Unavailable'}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-700 leading-relaxed">
                    {activeAnalysis.aprExplanation}
                  </p>

                  {activeAnalysis.missingFieldsForApr.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                      Missing fields preventing XIRR APR:{' '}
                      {activeAnalysis.missingFieldsForApr.join(', ')}
                    </div>
                  )}

                  {(activeLoan.penalCharges || activeLoan.prepaymentCharges) && (
                    <div className="text-[11px] text-zinc-600 space-y-1 pt-2 border-t border-zinc-200">
                      {activeLoan.penalCharges && (
                        <div>
                          <strong>Penal Charges:</strong> {activeLoan.penalCharges}
                        </div>
                      )}
                      {activeLoan.prepaymentCharges && (
                        <div>
                          <strong>Prepayment / Foreclosure:</strong>{' '}
                          {activeLoan.prepaymentCharges}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {activeAnalysis.cashFlows.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowCashFlows((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#F95B1A] hover:underline"
                    >
                      <span>
                        {showCashFlows
                          ? 'Hide APR cash-flow schedule'
                          : `Inspect ${activeAnalysis.cashFlows.length} XIRR cash flows`}
                      </span>
                      {showCashFlows ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {showCashFlows && (
                      <div className="mt-2 max-h-44 overflow-auto bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-100 text-[11px] font-mono">
                        {activeAnalysis.cashFlows.map((cf, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between px-2.5 py-1.5"
                          >
                            <span className="text-zinc-600 truncate pr-2">
                              {cf.date} · {cf.label}
                            </span>
                            <span
                              className={`tabular-nums shrink-0 ${
                                cf.amount >= 0 ? 'text-emerald-700' : 'text-zinc-900'
                              }`}
                            >
                              {formatINRPrecise(cf.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="glossy-card rounded-2xl p-6">
            <h3 className="font-display text-base font-semibold text-zinc-900 mb-3">
              Monthly EMI Repayment Schedule ({activeSchedule.length} Instalments)
            </h3>
            <div className="overflow-x-auto max-h-96 clean-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">#</th>
                    <th className="py-2.5 px-3 font-medium">Due Date</th>
                    <th className="py-2.5 px-3 font-medium text-right">EMI Amount</th>
                    <th className="py-2.5 px-3 font-medium text-right">Principal</th>
                    <th className="py-2.5 px-3 font-medium text-right">Interest</th>
                    <th className="py-2.5 px-3 font-medium text-right">Closing Principal</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {activeSchedule.map((row) => (
                    <tr key={row.id} className="hover:bg-zinc-50">
                      <td className="py-2 px-3 font-mono text-zinc-600 tabular-nums">
                        {row.installmentNumber}
                      </td>
                      <td className="py-2 px-3 text-zinc-700 tabular-nums whitespace-nowrap">
                        {formatDateDisplay(row.dueDate)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-medium text-zinc-900 tabular-nums">
                        {formatINRPrecise(row.emiAmount)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-zinc-700 tabular-nums">
                        {row.principalComponent !== null
                          ? formatINRPrecise(row.principalComponent)
                          : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-amber-700 tabular-nums">
                        {row.interestComponent !== null
                          ? formatINRPrecise(row.interestComponent)
                          : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-zinc-600 tabular-nums">
                        {row.closingPrincipal !== null
                          ? formatINRPrecise(row.closingPrincipal)
                          : '—'}
                      </td>
                      <td className="py-2 px-3">
                        <StatusLabel status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

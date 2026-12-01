import React, { useMemo, useState } from 'react';
import {
  EmiScheduleItem,
  FamilyMember,
  PaymentObligation,
  PersonalLoan,
  ScopeFilter,
  TransactionRecord,
} from '../../types/finance';
import {
  analyzePersonalLoan,
  formatINRPrecise,
  formatPeriodLabel,
  formatShortPeriodLabel,
  round2,
} from '../../utils/calculations';
import { ChartCanvas } from '../ChartCanvas';

interface ReportsViewProps {
  activePeriod: string;
  activeScope: ScopeFilter;
  familyMembers: FamilyMember[];
  personalLoans: PersonalLoan[];
  emiSchedules: EmiScheduleItem[];
  obligations: PaymentObligation[];
  transactions: TransactionRecord[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  activePeriod,
  activeScope,
  familyMembers,
  personalLoans,
  emiSchedules,
  obligations,
  transactions,
}) => {
  const [reportTab, setReportTab] = useState<'monthly' | 'annual'>('monthly');
  const [memberFilter, setMemberFilter] = useState<'scope' | 'all' | 'kk' | 'ds' | 'ns'>('scope');

  const selectedYear = activePeriod.slice(0, 4);
  const effectiveScope = memberFilter === 'scope' ? activeScope : memberFilter;

  const matchesScope = (holderId: string | null) =>
    effectiveScope === 'all' ? true : holderId === effectiveScope;

  // Monthly metrics
  const monthlyData = useMemo(() => {
    const monthObs = obligations.filter(
      (o) =>
        o.billingMonth === activePeriod &&
        o.status !== 'Cancelled' &&
        matchesScope(o.holderId)
    );
    const monthTxns = transactions.filter(
      (t) => t.billingMonth === activePeriod && matchesScope(t.holderId)
    );

    const cardPaid = round2(
      monthTxns
        .filter((t) => t.instrumentType === 'credit_card')
        .reduce((s, t) => s + t.amount, 0)
    );
    const loanPaid = round2(
      monthTxns
        .filter((t) => t.instrumentType === 'personal_loan')
        .reduce((s, t) => s + t.amount, 0)
    );
    const totalExpected = round2(
      monthObs.reduce((s, o) => s + o.expectedAmount, 0)
    );
    const totalPaid = round2(monthTxns.reduce((s, t) => s + t.amount, 0));
    const totalUnpaid = round2(
      Math.max(
        0,
        monthObs.reduce(
          (s, o) => s + Math.max(0, o.expectedAmount - o.actualPaidAmount),
          0
        )
      )
    );

    const memberBreakdown = familyMembers.map((m) => {
      const mObs = monthObs.filter((o) => o.holderId === m.id);
      const mTxns = monthTxns.filter((t) => t.holderId === m.id);
      return {
        member: m,
        expected: round2(mObs.reduce((s, o) => s + o.expectedAmount, 0)),
        paid: round2(mTxns.reduce((s, t) => s + t.amount, 0)),
      };
    });

    return {
      cardPaid,
      loanPaid,
      totalExpected,
      totalPaid,
      totalUnpaid,
      memberBreakdown,
    };
  }, [obligations, transactions, activePeriod, effectiveScope, familyMembers]);

  // Annual metrics
  const annualData = useMemo(() => {
    const yearTxns = transactions.filter(
      (t) => t.billingMonth.startsWith(selectedYear) && matchesScope(t.holderId)
    );
    const totalAnnualPayments = round2(
      yearTxns.reduce((s, t) => s + t.amount, 0)
    );
    const totalLoanEmisPaid = round2(
      yearTxns
        .filter((t) => t.instrumentType === 'personal_loan')
        .reduce((s, t) => s + t.amount, 0)
    );
    const totalCardPayments = round2(
      yearTxns
        .filter((t) => t.instrumentType === 'credit_card')
        .reduce((s, t) => s + t.amount, 0)
    );

    // Total interest paid from confirmed paid EMIs in selected year
    const paidEmiIds = new Set(
      yearTxns.map((t) => t.emiScheduleId).filter(Boolean)
    );
    const totalInterestPaid = round2(
      emiSchedules
        .filter((e) => paidEmiIds.has(e.id) && e.interestComponent !== null)
        .reduce((s, e) => s + (e.interestComponent || 0), 0)
    );

    const scopedLoans = personalLoans.filter((l) => matchesScope(l.borrowerId));
    const totalTaxesAndFees = round2(
      scopedLoans.reduce((s, l) => {
        const sched = emiSchedules.filter((e) => e.loanId === l.id);
        return s + analyzePersonalLoan(l, sched).totalFeesAndTaxes;
      }, 0)
    );

    const months = Array.from({ length: 12 }, (_, idx) => {
      const m = `${selectedYear}-${String(idx + 1).padStart(2, '0')}`;
      const mTxns = yearTxns.filter((t) => t.billingMonth === m);
      return {
        period: m,
        label: formatShortPeriodLabel(m),
        card: round2(
          mTxns
            .filter((t) => t.instrumentType === 'credit_card')
            .reduce((s, t) => s + t.amount, 0)
        ),
        loan: round2(
          mTxns
            .filter((t) => t.instrumentType === 'personal_loan')
            .reduce((s, t) => s + t.amount, 0)
        ),
      };
    });

    return {
      totalAnnualPayments,
      totalLoanEmisPaid,
      totalCardPayments,
      totalInterestPaid,
      totalTaxesAndFees,
      scopedLoans,
      months,
    };
  }, [transactions, emiSchedules, personalLoans, selectedYear, effectiveScope]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-full">
          <button
            type="button"
            onClick={() => setReportTab('monthly')}
            className={`px-4 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
              reportTab === 'monthly'
                ? 'bg-[#18181B] text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Monthly Report ({formatPeriodLabel(activePeriod)})
          </button>
          <button
            type="button"
            onClick={() => setReportTab('annual')}
            className={`px-4 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
              reportTab === 'annual'
                ? 'bg-[#18181B] text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Annual Report ({selectedYear})
          </button>
        </div>

        <select
          value={memberFilter}
          onChange={(e) =>
            setMemberFilter(e.target.value as 'scope' | 'all' | 'kk' | 'ds' | 'ns')
          }
          className="px-3.5 py-1.5 text-xs border border-zinc-200 rounded-full bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
        >
          <option value="scope">Follow Active Profile</option>
          <option value="all">Combined Family (KK · DS · NS)</option>
          {familyMembers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.shortCode})
            </option>
          ))}
        </select>
      </div>

      {reportTab === 'monthly' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Total Obligations</div>
              <div className="font-mono text-lg font-semibold text-zinc-900 tabular-nums mt-1">
                {formatINRPrecise(monthlyData.totalExpected)}
              </div>
            </div>
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Total Family Payments</div>
              <div className="font-mono text-lg font-semibold text-emerald-700 tabular-nums mt-1">
                {formatINRPrecise(monthlyData.totalPaid)}
              </div>
            </div>
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Credit Card Payments</div>
              <div className="font-mono text-lg font-semibold text-[#F95B1A] tabular-nums mt-1">
                {formatINRPrecise(monthlyData.cardPaid)}
              </div>
            </div>
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Personal Loan EMIs</div>
              <div className="font-mono text-lg font-semibold text-zinc-900 tabular-nums mt-1">
                {formatINRPrecise(monthlyData.loanPaid)}
              </div>
            </div>
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Unpaid / Outstanding</div>
              <div className="font-mono text-lg font-semibold text-amber-700 tabular-nums mt-1">
                {formatINRPrecise(monthlyData.totalUnpaid)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glossy-card rounded-2xl p-5">
              <h3 className="font-display text-sm font-semibold text-zinc-900 mb-4">
                Member-Wise Breakdown — {formatPeriodLabel(activePeriod)}
              </h3>
              <ChartCanvas
                type="bar"
                height={240}
                ariaLabel="Member-wise expected versus paid bar chart"
                data={{
                  labels: monthlyData.memberBreakdown.map((m) => m.member.name),
                  datasets: [
                    {
                      label: 'Expected (₹)',
                      data: monthlyData.memberBreakdown.map((m) => m.expected),
                      backgroundColor: '#D4D4D8',
                      borderRadius: 6,
                    },
                    {
                      label: 'Confirmed Paid (₹)',
                      data: monthlyData.memberBreakdown.map((m) => m.paid),
                      backgroundColor: '#F95B1A',
                      borderRadius: 6,
                    },
                  ],
                }}
                options={{
                  scales: {
                    y: { beginAtZero: true },
                  },
                }}
              />
            </div>

            <div className="glossy-card rounded-2xl p-5">
              <h3 className="font-display text-sm font-semibold text-zinc-900 mb-4">
                Paid vs Unpaid Obligations
              </h3>
              <ChartCanvas
                type="doughnut"
                height={240}
                ariaLabel="Paid versus unpaid doughnut chart"
                data={{
                  labels: ['Confirmed Paid (₹)', 'Unpaid / Remaining (₹)'],
                  datasets: [
                    {
                      data: [monthlyData.totalPaid, monthlyData.totalUnpaid],
                      backgroundColor: ['#18181B', '#F95B1A'],
                      borderWidth: 0,
                    },
                  ],
                }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Annual Payments ({selectedYear})</div>
              <div className="font-mono text-lg font-semibold text-zinc-900 tabular-nums mt-1">
                {formatINRPrecise(annualData.totalAnnualPayments)}
              </div>
            </div>
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Credit Card Paid</div>
              <div className="font-mono text-lg font-semibold text-[#F95B1A] tabular-nums mt-1">
                {formatINRPrecise(annualData.totalCardPayments)}
              </div>
            </div>
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Loan EMIs Paid</div>
              <div className="font-mono text-lg font-semibold text-zinc-900 tabular-nums mt-1">
                {formatINRPrecise(annualData.totalLoanEmisPaid)}
              </div>
            </div>
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Interest Paid ({selectedYear})</div>
              <div className="font-mono text-lg font-semibold text-amber-700 tabular-nums mt-1">
                {formatINRPrecise(annualData.totalInterestPaid)}
              </div>
            </div>
            <div className="glossy-card rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Loan Taxes &amp; Fees</div>
              <div className="font-mono text-lg font-semibold text-zinc-900 tabular-nums mt-1">
                {formatINRPrecise(annualData.totalTaxesAndFees)}
              </div>
            </div>
          </div>

          <div className="glossy-card rounded-2xl p-5">
            <h3 className="font-display text-sm font-semibold text-zinc-900 mb-4">
              Month-by-Month Payment Trend ({selectedYear})
            </h3>
            <ChartCanvas
              type="bar"
              height={280}
              ariaLabel="Month-by-month annual payment trend"
              data={{
                labels: annualData.months.map((m) => m.label),
                datasets: [
                  {
                    label: 'Credit Cards (₹)',
                    data: annualData.months.map((m) => m.card),
                    backgroundColor: '#F95B1A',
                    borderRadius: 4,
                  },
                  {
                    label: 'Personal Loan EMIs (₹)',
                    data: annualData.months.map((m) => m.loan),
                    backgroundColor: '#18181B',
                    borderRadius: 4,
                  },
                ],
              }}
              options={{
                scales: {
                  x: { stacked: true },
                  y: { stacked: true, beginAtZero: true },
                },
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

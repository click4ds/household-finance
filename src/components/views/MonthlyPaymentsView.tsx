import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  History,
  Lock,
} from 'lucide-react';
import {
  BankAccount,
  CreditCard,
  FamilyMember,
  MonthlySnapshot,
  PaymentObligation,
  PaymentStatus,
  PersonalLoan,
  ScopeFilter,
  TransactionRecord,
} from '../../types/finance';
import {
  formatDateDisplay,
  formatINRPrecise,
  formatPeriodLabel,
  round2,
} from '../../utils/calculations';
import { StatusLabel } from '../StatusLabel';

interface MonthlyPaymentsViewProps {
  activePeriod: string;
  onChangePeriod: (period: string) => void;
  activeScope: ScopeFilter;
  familyMembers: FamilyMember[];
  creditCards: CreditCard[];
  personalLoans: PersonalLoan[];
  bankAccounts: BankAccount[];
  obligations: PaymentObligation[];
  transactions: TransactionRecord[];
  monthlySnapshots: MonthlySnapshot[];
  onOpenMarkPaid: (obligation: PaymentObligation) => void;
  onOpenPaidAll: () => void;
}

export const MonthlyPaymentsView: React.FC<MonthlyPaymentsViewProps> = ({
  activePeriod,
  onChangePeriod,
  activeScope,
  familyMembers,
  creditCards,
  personalLoans,
  bankAccounts,
  obligations,
  transactions,
  monthlySnapshots,
  onOpenMarkPaid,
  onOpenPaidAll,
}) => {
  const [memberFilter, setMemberFilter] = useState<string>('scope');
  const [instrumentTypeFilter, setInstrumentTypeFilter] = useState<string>('all');
  const [specificInstrumentFilter, setSpecificInstrumentFilter] =
    useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [bankFilter, setBankFilter] = useState<string>('all');

  const effectiveMember =
    memberFilter === 'scope' ? activeScope : memberFilter;

  const monthObligations = useMemo(() => {
    return obligations
      .filter((o) => o.billingMonth === activePeriod)
      .filter((o) => {
        if (effectiveMember === 'all') return true;
        if (effectiveMember === 'unassigned') return o.holderId === null;
        return o.holderId === effectiveMember;
      })
      .filter((o) =>
        instrumentTypeFilter === 'all'
          ? true
          : o.instrumentType === instrumentTypeFilter
      )
      .filter((o) =>
        specificInstrumentFilter === 'all'
          ? true
          : o.instrumentId === specificInstrumentFilter
      )
      .filter((o) => (statusFilter === 'all' ? true : o.status === statusFilter))
      .filter((o) =>
        bankFilter === 'all' ? true : o.expectedBankAccountId === bankFilter
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [
    obligations,
    activePeriod,
    effectiveMember,
    instrumentTypeFilter,
    specificInstrumentFilter,
    statusFilter,
    bankFilter,
  ]);

  const summary = useMemo(() => {
    const active = monthObligations.filter((o) => o.status !== 'Cancelled');
    const totalExpected = round2(
      active.reduce((s, o) => s + o.expectedAmount, 0)
    );
    const totalPaid = round2(
      active.reduce((s, o) => s + o.actualPaidAmount, 0)
    );
    const totalOutstanding = round2(Math.max(0, totalExpected - totalPaid));
    const completed = active.filter((o) => o.status === 'Paid').length;
    const pending = active.filter((o) => o.status !== 'Paid').length;
    return { totalExpected, totalPaid, totalOutstanding, completed, pending };
  }, [monthObligations]);

  const monthSnapshot = monthlySnapshots.find(
    (s) => s.billingMonth === activePeriod
  );

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.billingMonth === activePeriod)
        .filter((t) =>
          effectiveMember === 'all'
            ? true
            : effectiveMember === 'unassigned'
            ? t.holderId === null
            : t.holderId === effectiveMember
        ),
    [transactions, activePeriod, effectiveMember]
  );

  const availablePeriods = useMemo(() => {
    const set = new Set<string>(['2026-12', '2027-01', activePeriod]);
    obligations.forEach((o) => set.add(o.billingMonth));
    monthlySnapshots.forEach((s) => set.add(s.billingMonth));
    return Array.from(set).sort();
  }, [obligations, monthlySnapshots, activePeriod]);

  return (
    <div className="space-y-6">
      {/* Header & Paid All Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-zinc-900">
            Monthly Payment Schedule — {formatPeriodLabel(activePeriod)}
          </h2>
          <p className="text-xs text-zinc-500">
            Scheduled obligations never auto-mark as Paid. Confirm each payment manually, then verify the month with Paid All.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {monthSnapshot && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <Lock className="w-3.5 h-3.5" />
              <span>Month Closed ({formatDateDisplay(monthSnapshot.closedAt.slice(0, 10))})</span>
            </span>
          )}
          <button
            type="button"
            onClick={onOpenPaidAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium rounded-full glossy-btn-dark transition-colors max-w-full cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4 text-[#F95B1A] shrink-0" />
            <span>Paid All (Verify &amp; Close Month)</span>
          </button>
        </div>
      </div>

      {/* Monthly Summary Cards */}
      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4">
        <div className="glossy-card rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Total Expected</div>
          <div className="font-mono text-lg font-semibold text-zinc-900 tabular-nums mt-1">
            {formatINRPrecise(summary.totalExpected)}
          </div>
        </div>
        <div className="glossy-card rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Total Actual Paid</div>
          <div className="font-mono text-lg font-semibold text-emerald-700 tabular-nums mt-1">
            {formatINRPrecise(summary.totalPaid)}
          </div>
        </div>
        <div className="glossy-card rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Outstanding</div>
          <div className="font-mono text-lg font-semibold text-[#F95B1A] tabular-nums mt-1">
            {formatINRPrecise(summary.totalOutstanding)}
          </div>
        </div>
        <div className="glossy-card rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Completed</div>
          <div className="font-mono text-lg font-semibold text-zinc-900 tabular-nums mt-1">
            {summary.completed}
          </div>
        </div>
        <div className="glossy-card rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Pending / Overdue</div>
          <div className="font-mono text-lg font-semibold text-red-600 tabular-nums mt-1">
            {summary.pending}
          </div>
        </div>
      </div>

      {/* Filters & Historical Month Navigation */}
      <div className="glossy-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Month / Year
          </label>
          <select
            value={activePeriod}
            onChange={(e) => onChangePeriod(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
          >
            {availablePeriods.map((p) => (
              <option key={p} value={p}>
                {formatPeriodLabel(p)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Family Member
          </label>
          <select
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
          >
            <option value="scope">Follow Profile Scope</option>
            <option value="all">All Members</option>
            {familyMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.shortCode})
              </option>
            ))}
            <option value="unassigned">Unassigned</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Category
          </label>
          <select
            value={instrumentTypeFilter}
            onChange={(e) => {
              setInstrumentTypeFilter(e.target.value);
              setSpecificInstrumentFilter('all');
            }}
            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
          >
            <option value="all">Cards &amp; Loans</option>
            <option value="credit_card">Credit Cards Only</option>
            <option value="personal_loan">Personal Loans Only</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Card or Loan
          </label>
          <select
            value={specificInstrumentFilter}
            onChange={(e) => setSpecificInstrumentFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
          >
            <option value="all">All Instruments</option>
            {instrumentTypeFilter !== 'personal_loan' &&
              creditCards.map((c) => (
                <option key={c.id} value={c.id}>
                  Card: {c.cardName}
                </option>
              ))}
            {instrumentTypeFilter !== 'credit_card' &&
              personalLoans.map((l) => (
                <option key={l.id} value={l.id}>
                  Loan: {l.loanName}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Payment Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
          >
            <option value="all">All Statuses</option>
            {(
              [
                'Upcoming',
                'Due',
                'Overdue',
                'Partially Paid',
                'Paid',
                'Cancelled',
              ] as PaymentStatus[]
            ).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Source Bank
          </label>
          <select
            value={bankFilter}
            onChange={(e) => setBankFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
          >
            <option value="all">All Bank Accounts</option>
            {bankAccounts.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bankName} ({b.nickname || b.accountType})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Obligations Table */}
      <div className="glossy-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th className="py-3 px-4 font-medium">Payment Name</th>
                <th className="py-3 px-4 font-medium">Owner</th>
                <th className="py-3 px-4 font-medium">Due Date</th>
                <th className="py-3 px-4 font-medium text-right">Expected</th>
                <th className="py-3 px-4 font-medium text-right">Actual Paid</th>
                <th className="py-3 px-4 font-medium">Source Account</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {monthObligations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-zinc-500">
                    No payment obligations scheduled for {formatPeriodLabel(activePeriod)} matching these filters.
                  </td>
                </tr>
              ) : (
                monthObligations.map((ob) => {
                  const owner = familyMembers.find((m) => m.id === ob.holderId);
                  const bank = bankAccounts.find(
                    (b) => b.id === ob.expectedBankAccountId
                  );
                  return (
                    <tr key={ob.id} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="py-3 px-4 font-medium text-zinc-900">
                        <div>{ob.paymentName}</div>
                        {ob.minimumDueReference !== null && (
                          <div className="text-[11px] text-zinc-400">
                            Min due ref: {formatINRPrecise(ob.minimumDueReference)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-zinc-700">
                        {owner ? `${owner.name} (${owner.shortCode})` : 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 text-zinc-700 tabular-nums whitespace-nowrap">
                        {formatDateDisplay(ob.dueDate)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                        {formatINRPrecise(ob.expectedAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-zinc-800 tabular-nums">
                        {formatINRPrecise(ob.actualPaidAmount)}
                      </td>
                      <td className="py-3 px-4 text-zinc-600">
                        {bank
                          ? `${bank.bankName} (${bank.nickname || bank.accountType})`
                          : 'Unlinked'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel status={ob.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {ob.status === 'Paid' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirmed</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenMarkPaid(ob)}
                            className="px-3.5 py-1.5 text-xs font-medium rounded-full glossy-btn-dark transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Mark as Paid
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Historical Snapshot Breakdown if closed */}
      {monthSnapshot && (
        <section className="glossy-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#F95B1A]" />
              <h3 className="font-display text-sm font-semibold text-zinc-900">
                Closed Monthly Snapshot — {formatPeriodLabel(monthSnapshot.billingMonth)}
              </h3>
            </div>
            <span className="text-xs text-zinc-500">
              Closed on {formatDateDisplay(monthSnapshot.closedAt.slice(0, 10))}
            </span>
          </div>

          {monthSnapshot.overrideUsed && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>Closed with Override:</strong> {monthSnapshot.overrideReason}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            {monthSnapshot.memberBreakdown
              .filter((m) => m.expected > 0 || m.paid > 0)
              .map((m) => (
                <div
                  key={m.holderId}
                  className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs"
                >
                  <div className="font-semibold text-zinc-900">{m.memberName}</div>
                  <div className="mt-1.5 flex justify-between">
                    <span className="text-zinc-500">Expected</span>
                    <span className="font-mono tabular-nums">
                      {formatINRPrecise(m.expected)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Paid</span>
                    <span className="font-mono text-emerald-700 tabular-nums">
                      {formatINRPrecise(m.paid)}
                    </span>
                  </div>
                </div>
              ))}
          </div>

          <div className="text-xs text-zinc-500">
            Confirmed transactions in {formatPeriodLabel(activePeriod)}: {monthTransactions.length}
          </div>
        </section>
      )}
    </div>
  );
};

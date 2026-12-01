import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Search, X } from 'lucide-react';
import {
  BankAccount,
  CreditCard,
  FamilyMember,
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

interface TransactionsViewProps {
  activeScope: ScopeFilter;
  familyMembers: FamilyMember[];
  creditCards: CreditCard[];
  personalLoans: PersonalLoan[];
  bankAccounts: BankAccount[];
  transactions: TransactionRecord[];
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  activeScope,
  familyMembers,
  bankAccounts,
  transactions,
}) => {
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [memberFilter, setMemberFilter] = useState('scope');
  const [instrumentTypeFilter, setInstrumentTypeFilter] = useState('all');
  const [bankFilter, setBankFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedTxn, setSelectedTxn] = useState<TransactionRecord | null>(null);

  const effectiveMember =
    memberFilter === 'scope' ? activeScope : memberFilter;

  const availableMonths = useMemo(() => {
    const set = new Set<string>(['2026-12', '2027-01']);
    transactions.forEach((t) => set.add(t.billingMonth));
    return Array.from(set).sort().reverse();
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (effectiveMember === 'all') return true;
        if (effectiveMember === 'unassigned') return t.holderId === null;
        return t.holderId === effectiveMember;
      })
      .filter((t) =>
        monthFilter === 'all' ? true : t.billingMonth === monthFilter
      )
      .filter((t) =>
        instrumentTypeFilter === 'all'
          ? true
          : t.instrumentType === instrumentTypeFilter
      )
      .filter((t) =>
        bankFilter === 'all' ? true : t.sourceBankAccountId === bankFilter
      )
      .filter((t) => (dateFrom ? t.transactionDate >= dateFrom : true))
      .filter((t) => (dateTo ? t.transactionDate <= dateTo : true))
      .filter((t) => {
        if (!q) return true;
        return (
          t.id.toLowerCase().includes(q) ||
          t.instrumentName.toLowerCase().includes(q) ||
          t.sourceBankAccountLabel.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const cmp =
          sortBy === 'date'
            ? a.transactionDate.localeCompare(b.transactionDate)
            : a.amount - b.amount;
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [
    transactions,
    effectiveMember,
    monthFilter,
    instrumentTypeFilter,
    bankFilter,
    dateFrom,
    dateTo,
    search,
    sortBy,
    sortDir,
  ]);

  const totalFilteredAmount = useMemo(
    () => round2(filtered.reduce((s, t) => s + t.amount, 0)),
    [filtered]
  );

  const toggleSort = (field: 'date' | 'amount') => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-zinc-900">
            Centralized Transaction Ledger
          </h2>
          <p className="text-xs text-zinc-500">
            Every confirmed payment creates an immutable historical record. Click any row to inspect full details.
          </p>
        </div>
        <div className="text-xs text-zinc-600 glossy-card rounded-full px-3.5 py-1.5">
          {filtered.length} record(s) · Total:{' '}
          <span className="font-mono font-semibold text-zinc-900 tabular-nums">
            {formatINRPrecise(totalFilteredAmount)}
          </span>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="glossy-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Search Ledger
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ID, card, loan, bank, notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Billing Month
          </label>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
          >
            <option value="all">All Months</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatPeriodLabel(m)}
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
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
            Instrument
          </label>
          <select
            value={instrumentTypeFilter}
            onChange={(e) => setInstrumentTypeFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
          >
            <option value="all">All Instruments</option>
            <option value="credit_card">Credit Cards</option>
            <option value="personal_loan">Personal Loans</option>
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
            <option value="all">All Accounts</option>
            {bankAccounts.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bankName} ({b.nickname || b.accountType})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 mb-1">
              From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2 py-1.5 text-[11px] border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 mb-1">
              To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2 py-1.5 text-[11px] border border-zinc-200 rounded-xl bg-white text-zinc-800 focus:outline-none focus:border-zinc-400"
            />
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="glossy-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th className="py-3 px-4 font-medium">Transaction ID</th>
                <th className="py-3 px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    <span>Date</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 font-medium">Instrument</th>
                <th className="py-3 px-4 font-medium">Member</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Source Bank Account</th>
                <th className="py-3 px-4 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    <span>Amount</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-zinc-500">
                    No confirmed transactions found matching your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const member = familyMembers.find((m) => m.id === t.holderId);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedTxn(t)}
                      className="hover:bg-zinc-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-zinc-700 whitespace-nowrap">
                        {t.id}
                      </td>
                      <td className="py-3 px-4 text-zinc-700 tabular-nums whitespace-nowrap">
                        {formatDateDisplay(t.transactionDate)}
                      </td>
                      <td className="py-3 px-4 font-medium text-zinc-900">
                        {t.instrumentName}
                      </td>
                      <td className="py-3 px-4 text-zinc-700">
                        {member ? `${member.name} (${member.shortCode})` : 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 text-zinc-600">
                        {t.transactionType}
                      </td>
                      <td className="py-3 px-4 text-zinc-600">
                        {t.sourceBankAccountLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                        {formatINRPrecise(t.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel status="Paid" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction Detail Inspection Modal */}
      {selectedTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
          <div className="glossy-card rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-900">
                  Transaction Details
                </h3>
                <div className="font-mono text-xs text-zinc-500">
                  {selectedTxn.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-zinc-100">
                <span className="text-zinc-500">Amount Confirmed</span>
                <span className="font-mono font-semibold text-base text-zinc-900 tabular-nums">
                  {formatINRPrecise(selectedTxn.amount)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-100">
                <span className="text-zinc-500">Payment Date</span>
                <span className="font-medium text-zinc-900">
                  {formatDateDisplay(selectedTxn.transactionDate)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-100">
                <span className="text-zinc-500">Billing Period</span>
                <span className="font-medium text-zinc-900">
                  {formatPeriodLabel(selectedTxn.billingMonth)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-100">
                <span className="text-zinc-500">Instrument</span>
                <span className="font-medium text-zinc-900">
                  {selectedTxn.instrumentName}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-100">
                <span className="text-zinc-500">Transaction Type</span>
                <span className="font-medium text-zinc-900">
                  {selectedTxn.transactionType}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-100">
                <span className="text-zinc-500">Source Bank Snapshot</span>
                <span className="font-medium text-zinc-900">
                  {selectedTxn.sourceBankAccountLabel}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-100">
                <span className="text-zinc-500">Obligation Reference</span>
                <span className="font-mono text-zinc-700">
                  {selectedTxn.obligationId}
                </span>
              </div>
              {selectedTxn.notes && (
                <div className="pt-1">
                  <div className="text-zinc-500 mb-1">Notes</div>
                  <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-800">
                    {selectedTxn.notes}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

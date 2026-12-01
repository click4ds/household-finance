import React from 'react';
import { ArrowRight, Building2, CreditCard as CardIcon, Landmark } from 'lucide-react';
import {
  BankAccount,
  CreditCard,
  EmiScheduleItem,
  FamilyMember,
  FamilyMemberId,
  NavSection,
  PaymentObligation,
  PersonalLoan,
  TransactionRecord,
} from '../../types/finance';
import {
  formatINRPrecise,
  formatPeriodLabel,
  round2,
} from '../../utils/calculations';

interface FamilyMembersViewProps {
  activePeriod: string;
  familyMembers: FamilyMember[];
  creditCards: CreditCard[];
  personalLoans: PersonalLoan[];
  bankAccounts: BankAccount[];
  emiSchedules: EmiScheduleItem[];
  obligations: PaymentObligation[];
  transactions: TransactionRecord[];
  onSwitchToMemberDashboard: (memberId: FamilyMemberId) => void;
  onNavigate: (nav: NavSection) => void;
}

export const FamilyMembersView: React.FC<FamilyMembersViewProps> = ({
  activePeriod,
  familyMembers,
  creditCards,
  personalLoans,
  bankAccounts,
  emiSchedules,
  obligations,
  transactions,
  onSwitchToMemberDashboard,
  onNavigate,
}) => {
  const unassignedCards = creditCards.filter((c) => c.holderId === null);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {familyMembers.map((member) => {
          const cards = creditCards.filter((c) => c.holderId === member.id);
          const loans = personalLoans.filter((l) => l.borrowerId === member.id);
          const banks = bankAccounts.filter((b) => b.holderId === member.id);
          const monthObs = obligations.filter(
            (o) =>
              o.holderId === member.id &&
              o.billingMonth === activePeriod &&
              o.status !== 'Cancelled'
          );
          const expectedMonth = round2(
            monthObs.reduce((s, o) => s + o.expectedAmount, 0)
          );
          const paidMonth = round2(
            monthObs.reduce((s, o) => s + o.actualPaidAmount, 0)
          );
          const remainingMonth = round2(Math.max(0, expectedMonth - paidMonth));

          const cardDebt = round2(
            cards.reduce((s, c) => s + (c.currentOutstanding ?? 0), 0)
          );
          const loanPrincipalOutstanding = round2(
            loans.reduce((s, loan) => {
              const sched = emiSchedules
                .filter((e) => e.loanId === loan.id)
                .sort((a, b) => a.installmentNumber - b.installmentNumber);
              const unpaid = sched.find((e) => e.status !== 'Paid');
              if (unpaid && unpaid.openingPrincipal !== null) {
                return s + unpaid.openingPrincipal;
              }
              if (sched.length > 0 && sched.every((e) => e.status === 'Paid')) {
                return s;
              }
              return s + loan.sanctionedAmount;
            }, 0)
          );

          const memberTxns = transactions.filter((t) => t.holderId === member.id);

          return (
            <div
              key={member.id}
              className="glossy-card rounded-2xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center text-white font-display font-bold text-sm"
                      style={{ backgroundColor: member.accentColor }}
                    >
                      {member.shortCode}
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-zinc-900">
                        {member.name}
                      </h3>
                      <div className="text-xs text-zinc-500">
                        Code: {member.shortCode} · {memberTxns.length} confirmed txns
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center bg-zinc-50 border border-zinc-200 rounded-xl p-3">
                  <div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                      <CardIcon className="w-3 h-3" />
                      <span>Cards</span>
                    </div>
                    <div className="font-mono text-base font-semibold text-zinc-900 tabular-nums">
                      {cards.length}
                    </div>
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                      <Landmark className="w-3 h-3" />
                      <span>Loans</span>
                    </div>
                    <div className="font-mono text-base font-semibold text-zinc-900 tabular-nums">
                      {loans.length}
                    </div>
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                      <Building2 className="w-3 h-3" />
                      <span>Banks</span>
                    </div>
                    <div className="font-mono text-base font-semibold text-zinc-900 tabular-nums">
                      {banks.length}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1 border-b border-zinc-100">
                    <span className="text-zinc-600">
                      Due ({formatPeriodLabel(activePeriod)})
                    </span>
                    <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                      {formatINRPrecise(expectedMonth)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-zinc-100">
                    <span className="text-zinc-600">Paid This Month</span>
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {formatINRPrecise(paidMonth)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-zinc-100">
                    <span className="text-zinc-600">Remaining This Month</span>
                    <span className="font-mono font-semibold text-[#F95B1A] tabular-nums">
                      {formatINRPrecise(remainingMonth)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-zinc-600">Outstanding Debt</span>
                    <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                      {formatINRPrecise(round2(cardDebt + loanPrincipalOutstanding))}
                    </span>
                  </div>
                </div>

                {cards.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-zinc-500 mb-1">
                      Assigned Cards
                    </div>
                    <div className="text-xs text-zinc-700 leading-relaxed">
                      {cards.map((c) => c.cardName).join(' · ')}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSwitchToMemberDashboard(member.id)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-full glossy-btn-dark transition-colors cursor-pointer"
              >
                <span>Open {member.shortCode} Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      {unassignedCards.length > 0 && (
        <div className="glossy-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-zinc-900">
              {unassignedCards.length} Cards Pending Ownership Assignment
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              {unassignedCards.map((c) => c.cardName).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cards')}
            className="px-4 py-2 text-xs font-semibold rounded-full glossy-btn-light whitespace-nowrap shrink-0 cursor-pointer"
          >
            Assign Owners in Card Register
          </button>
        </div>
      )}
    </div>
  );
};

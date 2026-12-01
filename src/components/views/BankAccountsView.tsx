import React, { useMemo, useState } from 'react';
import { Building2, Edit3, Plus, Save, Trash2, X } from 'lucide-react';
import {
  BankAccount,
  CreditCard,
  FamilyMember,
  FamilyMemberId,
  PersonalLoan,
  ScopeFilter,
} from '../../types/finance';
import { formatINRPrecise, round2 } from '../../utils/calculations';

interface BankAccountsViewProps {
  activeScope: ScopeFilter;
  familyMembers: FamilyMember[];
  bankAccounts: BankAccount[];
  creditCards: CreditCard[];
  personalLoans: PersonalLoan[];
  onSaveAccount: (account: BankAccount) => Promise<void>;
  onDeleteAccount: (accountId: string) => Promise<void>;
  modalOpen: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
}

export const BankAccountsView: React.FC<BankAccountsViewProps> = ({
  activeScope,
  familyMembers,
  bankAccounts,
  creditCards,
  personalLoans,
  onSaveAccount,
  onDeleteAccount,
  modalOpen,
  onOpenModal,
  onCloseModal,
}) => {
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [bankName, setBankName] = useState('');
  const [holderId, setHolderId] = useState<FamilyMemberId>(
    activeScope === 'all' ? 'ds' : activeScope
  );
  const [nickname, setNickname] = useState('');
  const [accountType, setAccountType] =
    useState<BankAccount['accountType']>('Savings');
  const [lastFour, setLastFour] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [currentBalance, setCurrentBalance] = useState('');
  const [notes, setNotes] = useState('');

  const scopedAccounts = useMemo(
    () =>
      bankAccounts.filter((b) =>
        activeScope === 'all' ? true : b.holderId === activeScope
      ),
    [bankAccounts, activeScope]
  );

  const openNew = () => {
    setEditing(null);
    setBankName('');
    setHolderId(activeScope === 'all' ? 'ds' : activeScope);
    setNickname('');
    setAccountType('Savings');
    setLastFour('');
    setOpeningBalance('');
    setCurrentBalance('');
    setNotes('');
    onOpenModal();
  };

  const openEdit = (acct: BankAccount) => {
    setEditing(acct);
    setBankName(acct.bankName);
    setHolderId(acct.holderId);
    setNickname(acct.nickname);
    setAccountType(acct.accountType);
    setLastFour(acct.lastFour);
    setOpeningBalance(
      acct.openingBalance !== null ? String(acct.openingBalance) : ''
    );
    setCurrentBalance(
      acct.currentBalance !== null ? String(acct.currentBalance) : ''
    );
    setNotes(acct.notes);
    onOpenModal();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim()) return;
    const now = new Date().toISOString();
    const toNum = (s: string) =>
      s.trim() && Number.isFinite(Number(s)) ? round2(Number(s)) : null;

    await onSaveAccount({
      id: editing?.id ?? `bank_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      bankName: bankName.trim(),
      holderId,
      nickname: nickname.trim() || `${bankName.trim()} ${accountType}`,
      accountType,
      lastFour: lastFour.replace(/\D/g, '').slice(0, 4),
      openingBalance: toNum(openingBalance),
      currentBalance: toNum(currentBalance),
      currency: 'INR',
      notes: notes.trim(),
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    });
    onCloseModal();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-zinc-500">
          {scopedAccounts.length} bank account(s) registered · Only last 4 digits stored · Balances are user-entered
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full glossy-btn-dark cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Bank Account</span>
        </button>
      </div>

      {scopedAccounts.length === 0 ? (
        <div className="glossy-card rounded-2xl p-10 text-center max-w-xl mx-auto space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFF3ED] text-[#F95B1A] flex items-center justify-center mx-auto">
            <Building2 className="w-5 h-5" />
          </div>
          <h3 className="font-display text-base font-semibold text-zinc-900">
            No Bank Accounts Registered Yet
          </h3>
          <p className="text-xs text-zinc-500">
            Add each family member&apos;s savings or salary accounts to link credit card bills and loan EMIs to their expected funding source.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full glossy-btn-dark cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Register First Bank Account</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {scopedAccounts.map((acct) => {
            const owner = familyMembers.find((m) => m.id === acct.holderId);
            const linkedCards = creditCards.filter(
              (c) => c.defaultPaymentBankId === acct.id
            );
            const linkedLoans = personalLoans.filter(
              (l) => l.linkedBankAccountId === acct.id
            );
            return (
              <div
                key={acct.id}
                className="glossy-card rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-base font-semibold text-zinc-900">
                        {acct.nickname || acct.bankName}
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5">
                        {acct.bankName} · {acct.accountType}
                        {acct.lastFour ? ` · ••${acct.lastFour}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(acct)}
                        className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-full"
                        aria-label="Edit bank account"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete bank account "${acct.nickname}"? Past historical transaction snapshots will remain preserved.`
                            )
                          ) {
                            onDeleteAccount(acct.id);
                          }
                        }}
                        className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-full"
                        aria-label="Delete bank account"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 bg-zinc-50 border border-zinc-200 rounded-xl p-3 text-xs">
                    <div>
                      <div className="text-[11px] text-zinc-500">Account Holder</div>
                      <div className="font-medium text-zinc-900 mt-0.5">
                        {owner ? `${owner.name} (${owner.shortCode})` : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500">
                        Entered Balance (INR)
                      </div>
                      <div className="font-mono font-semibold text-zinc-900 tabular-nums mt-0.5">
                        {acct.currentBalance !== null
                          ? formatINRPrecise(acct.currentBalance)
                          : 'Not provided'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-zinc-600 pt-3 border-t border-zinc-100 flex items-center justify-between">
                  <span>
                    Linked: {linkedCards.length} card(s) · {linkedLoans.length} loan(s)
                  </span>
                  <span className="font-mono text-zinc-400">INR</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
              <h3 className="font-display text-base font-semibold text-zinc-900">
                {editing ? 'Edit Bank Account' : 'Add Bank Account'}
              </h3>
              <button
                type="button"
                onClick={onCloseModal}
                className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Bank Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., HDFC Bank"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Account Holder *
                  </label>
                  <select
                    value={holderId}
                    onChange={(e) => setHolderId(e.target.value as FamilyMemberId)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white"
                  >
                    {familyMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.shortCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Account Nickname
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Salary Main"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Account Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) =>
                      setAccountType(e.target.value as BankAccount['accountType'])
                    }
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white"
                  >
                    <option value="Savings">Savings</option>
                    <option value="Salary">Salary</option>
                    <option value="Current">Current</option>
                    <option value="Joint">Joint</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Last 4 Digits Only
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="e.g., 4512"
                    value={lastFour}
                    onChange={(e) =>
                      setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Opening Balance (₹, Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Optional"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Current Balance (₹, Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Optional"
                    value={currentBalance}
                    onChange={(e) => setCurrentBalance(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  placeholder="Branch, auto-debit mandate notes, etc."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={onCloseModal}
                  className="px-4 py-2 text-xs font-semibold rounded-full glossy-btn-light"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-full glossy-btn-dark"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Bank Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

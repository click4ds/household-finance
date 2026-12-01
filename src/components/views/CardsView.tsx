import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard as CreditCardIcon,
  FileText,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BankAccount,
  CreditCard,
  FamilyMember,
  FamilyMemberId,
  MonthlyStatement,
  PaymentObligation,
  PdfDocumentRecord,
  ScopeFilter,
  TransactionRecord,
} from '../../types/finance';
import {
  formatDateDisplay,
  formatINRPrecise,
  round2,
} from '../../utils/calculations';
import { StatusLabel } from '../StatusLabel';

interface CardsViewProps {
  activePeriod: string;
  activeScope: ScopeFilter;
  selectedCardId: string | null;
  onSelectCard: (cardId: string | null) => void;
  familyMembers: FamilyMember[];
  creditCards: CreditCard[];
  bankAccounts: BankAccount[];
  monthlyStatements: MonthlyStatement[];
  obligations: PaymentObligation[];
  transactions: TransactionRecord[];
  pdfDocuments: PdfDocumentRecord[];
  onSaveCard: (card: CreditCard) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
  onOpenStatementModal: (card: CreditCard) => void;
  onOpenAddCardModal: boolean;
  onCloseAddCardModal: () => void;
  onTriggerAddCardModal: () => void;
}

const COLOR_SWATCHES = [
  '#18181B',
  '#F95B1A',
  '#0F766E',
  '#6D28D9',
  '#9D174D',
  '#DC2626',
  '#EA580C',
  '#A16207',
  '#3F3F46',
  '#BE185D',
];

export const CardsView: React.FC<CardsViewProps> = ({
  activePeriod,
  activeScope,
  selectedCardId,
  onSelectCard,
  familyMembers,
  creditCards,
  bankAccounts,
  monthlyStatements,
  obligations,
  transactions,
  onSaveCard,
  onDeleteCard,
  onOpenStatementModal,
  onOpenAddCardModal,
  onCloseAddCardModal,
  onTriggerAddCardModal,
}) => {
  const [ownerFilter, setOwnerFilter] = useState<'all' | FamilyMemberId | 'unassigned'>('all');

  useEffect(() => {
    if (activeScope !== 'all') {
      setOwnerFilter(activeScope);
    }
  }, [activeScope]);

  const filteredCards = useMemo(() => {
    return creditCards.filter((c) => {
      if (ownerFilter === 'all') return true;
      if (ownerFilter === 'unassigned') return c.holderId === null;
      return c.holderId === ownerFilter;
    });
  }, [creditCards, ownerFilter]);

  const activeCard = useMemo(() => {
    if (selectedCardId) {
      const found = creditCards.find((c) => c.id === selectedCardId);
      if (found) return found;
    }
    return filteredCards[0] || creditCards[0] || null;
  }, [selectedCardId, creditCards, filteredCards]);

  const [cardName, setCardName] = useState('');
  const [bankName, setBankName] = useState('');
  const [holderId, setHolderId] = useState<string>('');
  const [lastFour, setLastFour] = useState('');
  const [colorHex, setColorHex] = useState('#18181B');
  const [creditLimit, setCreditLimit] = useState('');
  const [currentOutstanding, setCurrentOutstanding] = useState('');
  const [statementGenDay, setStatementGenDay] = useState('');
  const [paymentDueDay, setPaymentDueDay] = useState('');
  const [billingCycle, setBillingCycle] = useState('');
  const [defaultPaymentBankId, setDefaultPaymentBankId] = useState('');
  const [rewardPointsBalance, setRewardPointsBalance] = useState('');
  const [notes, setNotes] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [newName, setNewName] = useState('');
  const [newBank, setNewBank] = useState('');
  const [newHolder, setNewHolder] = useState<string>(
    activeScope === 'all' ? '' : activeScope
  );
  const [newLastFour, setNewLastFour] = useState('');
  const [newColor, setNewColor] = useState('#F95B1A');

  useEffect(() => {
    if (!activeCard) return;
    setCardName(activeCard.cardName);
    setBankName(activeCard.bankName);
    setHolderId(activeCard.holderId || '');
    setLastFour(activeCard.lastFour || '');
    setColorHex(activeCard.colorHex || '#18181B');
    setCreditLimit(
      activeCard.creditLimit !== null ? String(activeCard.creditLimit) : ''
    );
    setCurrentOutstanding(
      activeCard.currentOutstanding !== null
        ? String(activeCard.currentOutstanding)
        : ''
    );
    setStatementGenDay(
      activeCard.statementGenDay !== null ? String(activeCard.statementGenDay) : ''
    );
    setPaymentDueDay(
      activeCard.paymentDueDay !== null ? String(activeCard.paymentDueDay) : ''
    );
    setBillingCycle(activeCard.billingCycle || '');
    setDefaultPaymentBankId(activeCard.defaultPaymentBankId || '');
    setRewardPointsBalance(
      activeCard.rewardPointsBalance !== null
        ? String(activeCard.rewardPointsBalance)
        : ''
    );
    setNotes(activeCard.notes || '');
    setSaveMessage(null);
  }, [activeCard]);

  const toNumOrNull = (v: string): number | null => {
    if (!v.trim()) return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? round2(n) : null;
  };

  const handleSaveCardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCard) return;
    setSaving(true);
    setSaveMessage(null);

    await onSaveCard({
      ...activeCard,
      cardName: cardName.trim() || activeCard.cardName,
      bankName: bankName.trim() || activeCard.bankName,
      holderId: (holderId || null) as FamilyMemberId | null,
      lastFour: lastFour.replace(/\D/g, '').slice(0, 4),
      colorHex,
      creditLimit: toNumOrNull(creditLimit),
      currentOutstanding: toNumOrNull(currentOutstanding),
      statementGenDay: statementGenDay.trim()
        ? Math.max(1, Math.min(31, Number(statementGenDay)))
        : null,
      paymentDueDay: paymentDueDay.trim()
        ? Math.max(1, Math.min(31, Number(paymentDueDay)))
        : null,
      billingCycle: billingCycle.trim(),
      defaultPaymentBankId: defaultPaymentBankId || null,
      rewardPointsBalance: toNumOrNull(rewardPointsBalance),
      notes: notes.trim(),
    });

    setSaving(false);
    setSaveMessage('Card details saved to IndexedDB.');
  };

  const handleCreateNewCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newBank.trim()) return;
    const now = new Date().toISOString();
    const id = `cc_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await onSaveCard({
      id,
      cardName: newName.trim().toUpperCase(),
      bankName: newBank.trim(),
      holderId: (newHolder || null) as FamilyMemberId | null,
      lastFour: newLastFour.replace(/\D/g, '').slice(0, 4),
      colorHex: newColor,
      creditLimit: null,
      currentOutstanding: null,
      statementGenDay: null,
      paymentDueDay: null,
      billingCycle: '',
      defaultPaymentBankId: null,
      rewardPointsBalance: null,
      rewardExpiryDate: null,
      rewardExpiryDisclosed: false,
      notes: '',
      createdAt: now,
      updatedAt: now,
    });
    setNewName('');
    setNewBank('');
    setNewLastFour('');
    onSelectCard(id);
    onCloseAddCardModal();
  };

  const cardStatements = useMemo(() => {
    if (!activeCard) return [];
    return monthlyStatements
      .filter((s) => s.cardId === activeCard.id)
      .sort((a, b) => b.statementPeriodKey.localeCompare(a.statementPeriodKey));
  }, [activeCard, monthlyStatements]);

  const cardTransactions = useMemo(() => {
    if (!activeCard) return [];
    return transactions
      .filter(
        (t) => t.instrumentType === 'credit_card' && t.instrumentId === activeCard.id
      )
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
  }, [activeCard, transactions]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-auto max-w-full flex flex-nowrap items-center gap-1 p-1 bg-zinc-200/70 rounded-full overflow-x-auto no-scrollbar">
          {(
            [
              ['all', `All Cards (${creditCards.length})`],
              ['ns', 'Nirmal Singh (NS)'],
              ['ds', 'Dharminder Singh (DS)'],
              ['kk', 'Kanwaljit Kaur (KK)'],
              ['unassigned', 'Unassigned'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setOwnerFilter(key)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                ownerFilter === key
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onTriggerAddCardModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full glossy-btn-dark whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Credit Card</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Compact Vertically Arranged Color-Coded Register */}
        <section
          aria-label="Color-Coded Credit Card Register"
          className="lg:col-span-4 glossy-card rounded-2xl overflow-hidden"
        >
          <div className="px-4 py-3.5 border-b border-zinc-200 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-zinc-900">
              Card Register ({filteredCards.length})
            </h2>
            <span className="text-[11px] text-zinc-500">Click to inspect</span>
          </div>

          <div className="divide-y divide-zinc-100 max-h-[680px] overflow-y-auto clean-scroll">
            {filteredCards.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                No cards match this owner filter.
              </div>
            ) : (
              filteredCards.map((card) => {
                const isSelected = activeCard?.id === card.id;
                const holder = familyMembers.find((m) => m.id === card.holderId);
                const ob = obligations.find(
                  (o) =>
                    o.instrumentType === 'credit_card' &&
                    o.instrumentId === card.id &&
                    o.billingMonth === activePeriod
                );
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onSelectCard(card.id)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#FFF3ED]' : 'hover:bg-zinc-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-8 h-6 rounded-md flex items-center justify-center text-[10px] font-mono font-semibold text-white shrink-0"
                        style={{ backgroundColor: card.colorHex }}
                      >
                        {holder ? holder.shortCode : '—'}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 truncate">
                          {card.cardName}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {holder ? holder.name : 'Unassigned Owner'}
                          {card.lastFour ? ` · ••${card.lastFour}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {ob ? (
                        <>
                          <div className="font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                            {formatINRPrecise(ob.expectedAmount)}
                          </div>
                          <StatusLabel status={ob.status} className="justify-end" />
                        </>
                      ) : (
                        <span className="text-[11px] text-zinc-400">No bill</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Detailed Card Profile & Editor */}
        <section className="lg:col-span-8 space-y-5">
          {!activeCard ? (
            <div className="glossy-card rounded-2xl p-10 text-center text-sm text-zinc-500">
              Select a credit card from the register to view or edit its details.
            </div>
          ) : (
            <>
              <div className="glossy-card rounded-2xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-zinc-200">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-12 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: activeCard.colorHex }}
                    >
                      <CreditCardIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-semibold text-zinc-900">
                        {activeCard.cardName}
                      </h2>
                      <div className="text-xs text-zinc-500">
                        {activeCard.bankName}
                        {activeCard.lastFour ? ` · Ending ••${activeCard.lastFour}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenStatementModal(activeCard)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full glossy-btn-dark whitespace-nowrap cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload / Add Statement</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete "${activeCard.cardName}" from the card register? Historical confirmed transactions will remain preserved.`
                          )
                        ) {
                          onDeleteCard(activeCard.id);
                          onSelectCard(null);
                        }
                      }}
                      className="p-2 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-full"
                      title="Delete card"
                      aria-label="Delete card"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSaveCardSubmit} className="pt-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Card Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Bank Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Cardholder (Assign Ownership)
                      </label>
                      <select
                        value={holderId}
                        onChange={(e) => setHolderId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white"
                      >
                        <option value="">Unassigned (Assign Later)</option>
                        {familyMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.shortCode})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Last 4 Digits
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        placeholder="e.g., 1828"
                        value={lastFour}
                        onChange={(e) =>
                          setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Credit Limit (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="Optional"
                        value={creditLimit}
                        onChange={(e) => setCreditLimit(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Current Outstanding (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="If known"
                        value={currentOutstanding}
                        onChange={(e) => setCurrentOutstanding(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Reward Points Balance
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="Optional"
                        value={rewardPointsBalance}
                        onChange={(e) => setRewardPointsBalance(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Statement Day (1–31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        placeholder="e.g., 12"
                        value={statementGenDay}
                        onChange={(e) => setStatementGenDay(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Payment Due Day (1–31)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        placeholder="e.g., 2"
                        value={paymentDueDay}
                        onChange={(e) => setPaymentDueDay(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Billing Cycle Label
                      </label>
                      <input
                        type="text"
                        placeholder="e.g., 13th to 12th"
                        value={billingCycle}
                        onChange={(e) => setBillingCycle(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Default Payment Account
                      </label>
                      <select
                        value={defaultPaymentBankId}
                        onChange={(e) => setDefaultPaymentBankId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white"
                      >
                        <option value="">Not linked</option>
                        {bankAccounts.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.bankName} — {b.nickname || b.accountType}
                            {b.lastFour ? ` ••${b.lastFour}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div>
                      <span className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Register Color Tag
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {COLOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setColorHex(hex)}
                            className={`w-6 h-6 rounded-md transition-transform ${
                              colorHex === hex
                                ? 'ring-2 ring-offset-2 ring-[#F95B1A] scale-110'
                                : ''
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Select color ${hex}`}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Notes
                      </label>
                      <input
                        type="text"
                        placeholder="Card variant, fee waiver threshold, etc."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
                    {saveMessage ? (
                      <div className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{saveMessage}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-400">
                        Changes persist immediately to IndexedDB upon clicking Save.
                      </span>
                    )}
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full glossy-btn-dark cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{saving ? 'Saving...' : 'Save Card Details'}</span>
                    </button>
                  </div>
                </form>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="glossy-card rounded-2xl p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-display text-sm font-semibold text-zinc-900">
                      Statements ({cardStatements.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => onOpenStatementModal(activeCard)}
                      className="text-xs font-semibold text-[#F95B1A] hover:underline cursor-pointer"
                    >
                      + Add Statement
                    </button>
                  </div>
                  {cardStatements.length === 0 ? (
                    <div className="text-xs text-zinc-500 py-4 text-center border border-dashed border-zinc-200 rounded-xl">
                      No monthly statements added yet for {activeCard.cardName}.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {cardStatements.map((s) => (
                        <div
                          key={s.id}
                          className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-zinc-900 flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-[#F95B1A]" />
                              <span>{s.statementPeriodLabel}</span>
                            </div>
                            <div className="text-zinc-500 mt-0.5">
                              Due {formatDateDisplay(s.dueDate)}
                              {s.minimumAmountDue !== null
                                ? ` · Min Due: ${formatINRPrecise(s.minimumAmountDue)}`
                                : ''}
                            </div>
                          </div>
                          <div className="text-right font-mono font-semibold text-zinc-900 tabular-nums">
                            {formatINRPrecise(s.totalStatementAmount)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="glossy-card rounded-2xl p-5">
                  <h3 className="font-display text-sm font-semibold text-zinc-900 mb-3">
                    Confirmed Payment History ({cardTransactions.length})
                  </h3>
                  {cardTransactions.length === 0 ? (
                    <div className="text-xs text-zinc-500 py-4 text-center border border-dashed border-zinc-200 rounded-xl">
                      No payments confirmed for this card yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {cardTransactions.map((t) => (
                        <div
                          key={t.id}
                          className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-medium text-zinc-900">
                              {formatDateDisplay(t.transactionDate)}
                            </div>
                            <div className="text-zinc-500 mt-0.5">
                              {t.sourceBankAccountLabel} · {t.id}
                            </div>
                          </div>
                          <div className="font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatINRPrecise(t.amount)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {onOpenAddCardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-md p-6">
            <h3 className="font-display text-base font-semibold text-zinc-900 mb-4">
              Register New Credit Card
            </h3>
            <form onSubmit={handleCreateNewCard} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Card Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., ICICI SAPPHIRO 4412"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Bank Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., ICICI Bank"
                  value={newBank}
                  onChange={(e) => setNewBank(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Cardholder
                  </label>
                  <select
                    value={newHolder}
                    onChange={(e) => setNewHolder(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white"
                  >
                    <option value="">Unassigned</option>
                    {familyMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.shortCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Last 4 Digits
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="Optional"
                    value={newLastFour}
                    onChange={(e) =>
                      setNewLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <span className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Color Tag
                </span>
                <div className="flex flex-wrap gap-2">
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewColor(hex)}
                      className={`w-6 h-6 rounded-md ${
                        newColor === hex ? 'ring-2 ring-offset-2 ring-[#F95B1A]' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={onCloseAddCardModal}
                  className="px-4 py-2 text-xs font-semibold rounded-full glossy-btn-light"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold rounded-full glossy-btn-dark"
                >
                  Save Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

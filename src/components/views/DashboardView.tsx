import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard as CreditCardIcon,
  Eye,
  EyeOff,
  FileText,
  Landmark,
  Search,
  Send,
  Wallet,
} from 'lucide-react';
import {
  BankAccount,
  CreditCard,
  EmiScheduleItem,
  FamilyMember,
  MonthlyStatement,
  NavSection,
  PaymentObligation,
  PersonalLoan,
  ScopeFilter,
  TransactionRecord,
} from '../../types/finance';
import {
  addMonthsToPeriod,
  formatDateDisplay,
  formatINRPrecise,
  formatPeriodLabel,
  formatShortPeriodLabel,
  getPeriodRange,
  round2,
} from '../../utils/calculations';
import { ChartCanvas } from '../ChartCanvas';
import { StatusLabel } from '../StatusLabel';

interface DashboardViewProps {
  activePeriod: string;
  activeScope: ScopeFilter;
  familyMembers: FamilyMember[];
  creditCards: CreditCard[];
  personalLoans: PersonalLoan[];
  emiSchedules: EmiScheduleItem[];
  bankAccounts: BankAccount[];
  monthlyStatements: MonthlyStatement[];
  obligations: PaymentObligation[];
  transactions: TransactionRecord[];
  onNavigate: (nav: NavSection) => void;
  onSelectCardFromDashboard: (cardId: string) => void;
  onQuickConfirmPayment: (payload: {
    obligationId: string;
    amount: number;
    paymentDate: string;
    sourceBankAccountId: string | null;
    sourceBankAccountLabel: string;
    notes: string;
    isCustomAmount: boolean;
    submissionToken: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

type ChartRange = 'day' | 'week' | 'month' | '6month';

export const DashboardView: React.FC<DashboardViewProps> = ({
  activePeriod,
  activeScope,
  familyMembers,
  creditCards,
  personalLoans,
  emiSchedules,
  bankAccounts,
  monthlyStatements,
  obligations,
  transactions,
  onNavigate,
  onSelectCardFromDashboard,
  onQuickConfirmPayment,
}) => {
  const [chartRange, setChartRange] = useState<ChartRange>('6month');
  const [hideBalances, setHideBalances] = useState(false);
  const [txnSearch, setTxnSearch] = useState('');
  const [txnSortField, setTxnSortField] = useState<'date' | 'amount'>('date');
  const [txnSortDir, setTxnSortDir] = useState<'asc' | 'desc'>('desc');

  // Quick Payment Entry State
  const [selectedObligationId, setSelectedObligationId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payBankId, setPayBankId] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payFeedback, setPayFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);
  const [submittingPay, setSubmittingPay] = useState(false);

  // Contained 1-card-at-a-time carousel state
  const [visibleCards, setVisibleCards] = useState<number>(() => {
    if (typeof window === 'undefined') return 3;
    if (window.innerWidth < 640) return 1;
    if (window.innerWidth < 1024) return 2;
    return 3;
  });
  const [cardSlideIdx, setCardSlideIdx] = useState(0);
  const [dragPx, setDragPx] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  useEffect(() => {
    const updateCount = () => {
      if (window.innerWidth < 640) setVisibleCards(1);
      else if (window.innerWidth < 1024) setVisibleCards(2);
      else setVisibleCards(3);
    };
    updateCount();
    window.addEventListener('resize', updateCount);
    return () => window.removeEventListener('resize', updateCount);
  }, []);

  const matchesScope = (holderId: string | null) =>
    activeScope === 'all' ? true : holderId === activeScope;

  const scopedCards = useMemo(
    () => creditCards.filter((c) => matchesScope(c.holderId)),
    [creditCards, activeScope]
  );

  const maxCardSlideIdx = Math.max(0, scopedCards.length - visibleCards);

  useEffect(() => {
    setCardSlideIdx(0);
  }, [activeScope]);

  useEffect(() => {
    setCardSlideIdx((idx) => Math.min(idx, maxCardSlideIdx));
  }, [maxCardSlideIdx]);

  const stepCardSlide = (delta: -1 | 1) => {
    setCardSlideIdx((prev) => Math.max(0, Math.min(maxCardSlideIdx, prev + delta)));
  };

  const handleCardTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
    didSwipeRef.current = false;
    setDragPx(0);
  };

  const handleCardTouchMove = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const t = e.touches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
      didSwipeRef.current = true;
      const clamped = Math.max(-65, Math.min(65, dx));
      setDragPx(clamped);
    }
  };

  const handleCardTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const t = e.changedTouches[0];
    touchStartRef.current = null;
    if (start && t) {
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 34) {
        didSwipeRef.current = true;
        if (dx < 0) stepCardSlide(1);
        else stepCardSlide(-1);
      }
    }
    setDragPx(0);
  };

  const scopedLoans = useMemo(
    () => personalLoans.filter((l) => matchesScope(l.borrowerId)),
    [personalLoans, activeScope]
  );

  const monthObligations = useMemo(
    () =>
      obligations.filter(
        (o) =>
          o.billingMonth === activePeriod &&
          o.status !== 'Cancelled' &&
          matchesScope(o.holderId)
      ),
    [obligations, activePeriod, activeScope]
  );

  const pendingObligations = useMemo(
    () =>
      obligations.filter(
        (o) =>
          o.status !== 'Paid' &&
          o.status !== 'Cancelled' &&
          matchesScope(o.holderId)
      ),
    [obligations, activeScope]
  );

  const kpis = useMemo(() => {
    const totalExpected = round2(
      monthObligations.reduce((s, o) => s + o.expectedAmount, 0)
    );
    const totalPaid = round2(
      monthObligations.reduce((s, o) => s + o.actualPaidAmount, 0)
    );
    const remainingUnpaid = round2(Math.max(0, totalExpected - totalPaid));
    const paidCount = monthObligations.filter((o) => o.status === 'Paid').length;
    const upcomingCount = monthObligations.filter(
      (o) => o.status !== 'Paid'
    ).length;

    const cardTotal = round2(
      monthObligations
        .filter((o) => o.instrumentType === 'credit_card')
        .reduce((s, o) => s + o.expectedAmount, 0)
    );
    const loanTotal = round2(
      monthObligations
        .filter((o) => o.instrumentType === 'personal_loan')
        .reduce((s, o) => s + o.expectedAmount, 0)
    );

    return {
      totalExpected,
      totalPaid,
      remainingUnpaid,
      paidCount,
      upcomingCount,
      cardTotal,
      loanTotal,
    };
  }, [monthObligations]);

  const memberTotals = useMemo(() => {
    return familyMembers.map((m) => {
      const mObs = obligations.filter(
        (o) =>
          o.billingMonth === activePeriod &&
          o.status !== 'Cancelled' &&
          o.holderId === m.id
      );
      return {
        member: m,
        expected: round2(mObs.reduce((s, o) => s + o.expectedAmount, 0)),
        paid: round2(mObs.reduce((s, o) => s + o.actualPaidAmount, 0)),
      };
    });
  }, [familyMembers, obligations, activePeriod]);

  // Chart data derived strictly from actual saved obligations & transactions
  // Uses solid neutral bars + solid Signal Orange (#F95B1A) highlight, zero gradients, zero blue
  const chartData = useMemo(() => {
    if (chartRange === '6month') {
      const periods = getPeriodRange(activePeriod, 6);
      const labels = periods.map((p) => formatShortPeriodLabel(p));
      const expectedSeries = periods.map((p) =>
        round2(
          obligations
            .filter(
              (o) =>
                o.billingMonth === p &&
                o.status !== 'Cancelled' &&
                matchesScope(o.holderId)
            )
            .reduce((s, o) => s + o.expectedAmount, 0)
        )
      );
      const paidSeries = periods.map((p) =>
        round2(
          obligations
            .filter(
              (o) =>
                o.billingMonth === p &&
                o.status !== 'Cancelled' &&
                matchesScope(o.holderId)
            )
            .reduce((s, o) => s + o.actualPaidAmount, 0)
        )
      );

      return {
        labels,
        datasets: [
          {
            label: 'Total Obligations (₹)',
            data: expectedSeries,
            backgroundColor: periods.map((p) =>
              p === activePeriod ? '#F95B1A' : '#E4E4E7'
            ),
            borderRadius: 8,
            borderSkipped: false as const,
          },
          {
            label: 'Confirmed Paid (₹)',
            data: paidSeries,
            backgroundColor: '#18181B',
            borderRadius: 8,
            borderSkipped: false as const,
          },
        ],
      };
    }

    if (chartRange === 'month') {
      const prev1 = addMonthsToPeriod(activePeriod, -1);
      const periods = [prev1, activePeriod, addMonthsToPeriod(activePeriod, 1)];
      return {
        labels: periods.map((p) => formatShortPeriodLabel(p)),
        datasets: [
          {
            label: 'Obligations (₹)',
            data: periods.map((p) =>
              round2(
                obligations
                  .filter(
                    (o) =>
                      o.billingMonth === p &&
                      o.status !== 'Cancelled' &&
                      matchesScope(o.holderId)
                  )
                  .reduce((s, o) => s + o.expectedAmount, 0)
              )
            ),
            backgroundColor: periods.map((p) =>
              p === activePeriod ? '#F95B1A' : '#E4E4E7'
            ),
            borderRadius: 8,
          },
          {
            label: 'Paid (₹)',
            data: periods.map((p) =>
              round2(
                obligations
                  .filter(
                    (o) =>
                      o.billingMonth === p &&
                      o.status !== 'Cancelled' &&
                      matchesScope(o.holderId)
                  )
                  .reduce((s, o) => s + o.actualPaidAmount, 0)
              )
            ),
            backgroundColor: '#18181B',
            borderRadius: 8,
          },
        ],
      };
    }

    if (chartRange === 'week') {
      const weeks = ['Days 1–7', 'Days 8–14', 'Days 15–21', 'Days 22–31'];
      const bucketDue = [0, 0, 0, 0];
      const bucketPaid = [0, 0, 0, 0];
      for (const ob of monthObligations) {
        const day = Number(ob.dueDate.split('-')[2]) || 1;
        const idx = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
        bucketDue[idx] = round2(bucketDue[idx] + ob.expectedAmount);
        bucketPaid[idx] = round2(bucketPaid[idx] + ob.actualPaidAmount);
      }
      return {
        labels: weeks,
        datasets: [
          {
            label: 'Scheduled Due (₹)',
            data: bucketDue,
            backgroundColor: '#F95B1A',
            borderRadius: 8,
          },
          {
            label: 'Confirmed Paid (₹)',
            data: bucketPaid,
            backgroundColor: '#18181B',
            borderRadius: 8,
          },
        ],
      };
    }

    const days = Array.from({ length: 31 }, (_, i) => String(i + 1));
    const dayExpected = Array(31).fill(0);
    const dayPaid = Array(31).fill(0);
    for (const ob of monthObligations) {
      const d = Math.min(31, Math.max(1, Number(ob.dueDate.split('-')[2]) || 1));
      dayExpected[d - 1] = round2(dayExpected[d - 1] + ob.expectedAmount);
    }
    for (const txn of transactions) {
      if (txn.billingMonth === activePeriod && matchesScope(txn.holderId)) {
        const d = Math.min(
          31,
          Math.max(1, Number(txn.transactionDate.split('-')[2]) || 1)
        );
        dayPaid[d - 1] = round2(dayPaid[d - 1] + txn.amount);
      }
    }
    return {
      labels: days,
      datasets: [
        {
          label: 'Due on Day (₹)',
          data: dayExpected,
          backgroundColor: '#F95B1A',
          borderRadius: 4,
        },
        {
          label: 'Paid on Day (₹)',
          data: dayPaid,
          backgroundColor: '#18181B',
          borderRadius: 4,
        },
      ],
    };
  }, [chartRange, activePeriod, obligations, transactions, monthObligations, activeScope]);

  const selectedObligation = pendingObligations.find(
    (o) => o.id === selectedObligationId
  );

  const handleSelectObligation = (id: string) => {
    setSelectedObligationId(id);
    setPayFeedback(null);
    const ob = pendingObligations.find((o) => o.id === id);
    if (ob) {
      const remaining = Math.max(0, round2(ob.expectedAmount - ob.actualPaidAmount));
      setPayAmount(String(remaining));
      setPayBankId(ob.expectedBankAccountId || '');
    } else {
      setPayAmount('');
      setPayBankId('');
    }
  };

  const handleQuickPaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObligation || submittingPay) return;
    setPayFeedback(null);

    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayFeedback({
        type: 'err',
        msg: 'Enter a valid payment amount greater than ₹0.',
      });
      return;
    }
    const bankObj = bankAccounts.find((b) => b.id === payBankId);
    const bankLabel = bankObj
      ? `${bankObj.bankName} · ${bankObj.nickname || bankObj.accountType}${bankObj.lastFour ? ` (••${bankObj.lastFour})` : ''}`
      : 'Manual / Unlinked Account';

    const remaining = round2(
      selectedObligation.expectedAmount - selectedObligation.actualPaidAmount
    );

    setSubmittingPay(true);
    const res = await onQuickConfirmPayment({
      obligationId: selectedObligation.id,
      amount: round2(amt),
      paymentDate: payDate,
      sourceBankAccountId: bankObj ? bankObj.id : null,
      sourceBankAccountLabel: bankLabel,
      notes: payNotes,
      isCustomAmount: Math.abs(amt - remaining) > 0.01,
      submissionToken: `quick_${selectedObligation.id}_${Date.now()}`,
    });
    setSubmittingPay(false);

    if (!res.ok) {
      setPayFeedback({ type: 'err', msg: res.error || 'Payment failed.' });
      return;
    }

    setPayFeedback({
      type: 'ok',
      msg: `Payment of ${formatINRPrecise(amt)} recorded for ${selectedObligation.paymentName}.`,
    });
    setSelectedObligationId('');
    setPayAmount('');
    setPayNotes('');
  };

  const recentTransactions = useMemo(() => {
    const q = txnSearch.trim().toLowerCase();
    return transactions
      .filter((t) => matchesScope(t.holderId))
      .filter((t) => {
        if (!q) return true;
        return (
          t.instrumentName.toLowerCase().includes(q) ||
          t.sourceBankAccountLabel.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          t.transactionType.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const cmp =
          txnSortField === 'date'
            ? a.transactionDate.localeCompare(b.transactionDate)
            : a.amount - b.amount;
        return txnSortDir === 'asc' ? cmp : -cmp;
      })
      .slice(0, 8);
  }, [transactions, activeScope, txnSearch, txnSortField, txnSortDir]);

  const maskValue = (formatted: string) =>
    hideBalances ? '₹ ••••••' : formatted;

  const cardRatioPct =
    kpis.totalExpected > 0
      ? Math.round((kpis.cardTotal / kpis.totalExpected) * 100)
      : 0;
  const loanRatioPct =
    kpis.totalExpected > 0 ? Math.max(0, 100 - cardRatioPct) : 0;

  const scrollToQuickPay = () => {
    document
      .getElementById('quick-payment-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      {/* PRIMARY BENTO GRID (Modeled directly on reference image) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT COLUMN (Hero Total + Earning/Payment Bar Chart) */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          {/* Hero Card: Total Monthly Obligations */}
          <section className="glossy-card rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 min-w-0">
            <div className="flex items-start justify-between gap-2.5 min-w-0">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-700 shrink-0">
                  <Wallet className="w-4 h-4" />
                </span>
                <div className="text-sm font-medium text-zinc-700 leading-snug min-w-0">
                  <span className="block sm:inline">Total Obligations</span>{' '}
                  <span className="block sm:inline text-xs sm:text-sm text-zinc-500 sm:text-zinc-700">
                    ({formatShortPeriodLabel(activePeriod)})
                  </span>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-xs font-semibold text-zinc-700 whitespace-nowrap shrink-0">
                <span>INR ₹</span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="font-mono text-2xl sm:text-4xl font-semibold text-zinc-900 tabular-nums tracking-tight break-words min-w-0">
                {maskValue(formatINRPrecise(kpis.totalExpected))}
              </div>
              <button
                type="button"
                onClick={() => setHideBalances((v) => !v)}
                className="p-2 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 transition-colors cursor-pointer"
                aria-label={hideBalances ? 'Show amounts' : 'Hide amounts'}
                title={hideBalances ? 'Show amounts' : 'Hide amounts'}
              >
                {hideBalances ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="text-xs text-zinc-500">
              {kpis.paidCount} paid · {kpis.upcomingCount} pending or due in{' '}
              {formatPeriodLabel(activePeriod)}
            </div>

            {/* 3 Glossy Action Buttons matching reference */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={scrollToQuickPay}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold glossy-btn-dark transition-colors whitespace-nowrap cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>Record Payment</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cards')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold glossy-btn-light transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Add Card Bill</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('loans')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold glossy-btn-light transition-colors whitespace-nowrap cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5 shrink-0" />
                <span>Add Loan / KFS</span>
              </button>
            </div>
          </section>

          {/* Chart Card: Monthly Payment & Obligation Overview */}
          <section className="glossy-card rounded-2xl p-4 sm:p-6 flex-1 flex flex-col justify-between gap-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <div className="text-sm font-medium text-zinc-700">
                  Obligation &amp; Payment Overview
                </div>
                <div className="font-mono text-xl sm:text-2xl font-semibold text-zinc-900 tabular-nums mt-1 break-words">
                  {maskValue(formatINRPrecise(kpis.totalPaid))}
                  <span className="block sm:inline text-xs font-sans font-normal text-zinc-500 sm:ml-2 mt-0.5 sm:mt-0">
                    paid this month
                  </span>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-zinc-100 border border-zinc-200 rounded-full self-start max-w-full overflow-x-auto no-scrollbar shrink-0">
                {(
                  [
                    ['day', 'Day'],
                    ['week', 'Week'],
                    ['month', 'Month'],
                    ['6month', '6M'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setChartRange(key)}
                    className={`px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      chartRange === key
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-[220px] sm:min-h-[240px] w-full overflow-hidden">
              <ChartCanvas
                type="bar"
                data={chartData}
                height={240}
                ariaLabel="Monthly obligations and payments bar chart"
                options={{
                  scales: {
                    y: {
                      beginAtZero: true,
                      grid: { color: 'rgba(161, 161, 170, 0.16)' },
                      ticks: {
                        font: { family: 'JetBrains Mono, monospace', size: 11 },
                        callback: (val) =>
                          `₹${Number(val).toLocaleString('en-IN')}`,
                      },
                    },
                    x: {
                      grid: { display: false },
                      ticks: {
                        font: { family: 'DM Sans, sans-serif', size: 11 },
                      },
                    },
                  },
                }}
              />
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (2 Top KPIs + Split + Signal Orange Card + Dark Obsidian Goals/Loans Card) */}
        <div className="lg:col-span-6 flex flex-col gap-4 sm:gap-5 min-w-0">
          {/* Top 2 Small Glossy Cards */}
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3.5 sm:gap-5">
            <div className="glossy-card rounded-2xl p-4 sm:p-5 space-y-2 min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-600">
                <span className="w-7 h-7 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-emerald-700 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
                <span>Confirmed Paid</span>
              </div>
              <div className="font-mono text-xl sm:text-2xl font-semibold text-zinc-900 tabular-nums break-words">
                {maskValue(formatINRPrecise(kpis.totalPaid))}
              </div>
              <div className="text-xs text-emerald-700 font-medium">
                {kpis.paidCount} obligation(s) verified
              </div>
            </div>

            <div className="glossy-card rounded-2xl p-4 sm:p-5 space-y-2 min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-600">
                <span className="w-7 h-7 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-[#F95B1A] shrink-0">
                  <CalendarClock className="w-3.5 h-3.5" />
                </span>
                <span>Remaining Unpaid</span>
              </div>
              <div className="font-mono text-xl sm:text-2xl font-semibold text-zinc-900 tabular-nums break-words">
                {maskValue(formatINRPrecise(kpis.remainingUnpaid))}
              </div>
              <div className="text-xs text-[#F95B1A] font-medium">
                {kpis.upcomingCount} pending or due
              </div>
            </div>
          </div>

          {/* Middle 2 Cards: Obligation Split + Solid Signal Orange Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            {/* Obligation Mix Card */}
            <div className="glossy-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
              <div>
                <div className="text-xs font-medium text-zinc-600">
                  Obligation Mix ({formatShortPeriodLabel(activePeriod)})
                </div>
                <div className="font-mono text-xl sm:text-2xl font-semibold text-zinc-900 tabular-nums mt-1.5 break-words">
                  {maskValue(formatINRPrecise(kpis.totalExpected))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-[11px] font-mono text-zinc-600 tabular-nums">
                  <span>Cards {cardRatioPct}%</span>
                  <span>Loans {loanRatioPct}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-zinc-100 overflow-hidden flex">
                  <div
                    className="h-full bg-[#18181B]"
                    style={{ width: `${cardRatioPct}%` }}
                  />
                  <div
                    className="h-full bg-[#F95B1A]"
                    style={{ width: `${loanRatioPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-zinc-600 pt-1">
                  <span>Cards: {formatINRPrecise(kpis.cardTotal)}</span>
                  <span>EMIs: {formatINRPrecise(kpis.loanTotal)}</span>
                </div>
              </div>
            </div>

            {/* Solid Signal Orange Family Summary Card (zero gradients!) */}
            <div className="glossy-orange-card rounded-2xl p-4 sm:p-5 text-white flex flex-col justify-between gap-4 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-display text-sm font-semibold">
                    Household Snapshot
                  </div>
                  <div className="text-[11px] text-white/85 truncate">
                    {formatPeriodLabel(activePeriod)} · Member Totals
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('payments')}
                  className="px-2.5 py-1 rounded-full bg-white text-zinc-900 text-[11px] font-semibold hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Paid All
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/25">
                {memberTotals.map((mt) => (
                  <div key={mt.member.id} className="min-w-0">
                    <div className="text-[11px] text-white/85 truncate">
                      {mt.member.shortCode}
                    </div>
                    <div className="font-mono text-[11px] sm:text-xs font-semibold tabular-nums truncate mt-0.5">
                      {maskValue(formatINRPrecise(mt.expected))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dark Obsidian Panel matching "My Savings Goals" in reference */}
          <div className="glossy-dark-card rounded-2xl p-4 sm:p-5 text-white flex-1 flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-white shrink-0">
                  <Landmark className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-semibold text-white truncate">
                    Loans &amp; Upcoming Schedule
                  </h2>
                  <p className="text-[11px] text-zinc-400 truncate">
                    Repayment progress &amp; next dues
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="px-3 py-1.5 rounded-full bg-white text-zinc-900 text-xs font-semibold hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Schedule
              </button>
            </div>

            <div className="space-y-2.5">
              {scopedLoans.length > 0 ? (
                scopedLoans.slice(0, 3).map((loan) => {
                  const sched = emiSchedules.filter((e) => e.loanId === loan.id);
                  const paid = sched.filter((e) => e.status === 'Paid').length;
                  const total = sched.length || loan.totalEmis;
                  const pct = Math.round((paid / total) * 100);
                  return (
                    <div
                      key={loan.id}
                      onClick={() => onNavigate('loans')}
                      className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl bg-[#242429] border border-zinc-800 hover:border-zinc-700 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-white truncate">
                          {loan.loanName}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          EMI {formatINRPrecise(loan.emiAmount)}
                        </div>
                      </div>
                      <div className="w-20 sm:w-28 shrink-0">
                        <div className="flex justify-between text-[11px] font-mono text-zinc-300 mb-1 tabular-nums">
                          <span>{pct}%</span>
                          <span>
                            {paid}/{total}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-zinc-700 overflow-hidden">
                          <div
                            className="h-full bg-[#F95B1A] rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : pendingObligations.length > 0 ? (
                pendingObligations.slice(0, 3).map((ob) => (
                  <div
                    key={ob.id}
                    onClick={() => onNavigate('payments')}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#242429] border border-zinc-800 hover:border-zinc-700 cursor-pointer text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-white truncate">
                        {ob.paymentName}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Due {formatDateDisplay(ob.dueDate)}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#F95B1A] tabular-nums shrink-0">
                      {formatINRPrecise(
                        round2(ob.expectedAmount - ob.actualPaidAmount)
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-4 py-5 rounded-xl bg-[#242429] border border-zinc-800 text-xs text-zinc-400 text-center">
                  No personal loans or pending obligations recorded yet for this timeline.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CONTAINED CREDIT CARD CAROUSEL (Swipes strictly 1 card at a time on mobile, stops cleanly per slide) */}
      <section className="glossy-card rounded-2xl p-4 sm:p-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Credit Cards ({scopedCards.length})
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Swipe or tap arrows to move one card at a time. Tap any card to edit details or upload a statement.
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            {scopedCards.length > visibleCards && (
              <div className="inline-flex items-center gap-1.5 bg-zinc-100 border border-zinc-200 rounded-full p-1">
                <button
                  type="button"
                  onClick={() => stepCardSlide(-1)}
                  disabled={cardSlideIdx === 0}
                  aria-label="Previous credit card"
                  className="w-8 h-8 rounded-full bg-white text-zinc-800 border border-zinc-200 flex items-center justify-center disabled:opacity-40 hover:bg-zinc-50 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 font-mono text-[11px] font-semibold text-zinc-700 tabular-nums whitespace-nowrap">
                  {cardSlideIdx + 1} / {scopedCards.length}
                </span>
                <button
                  type="button"
                  onClick={() => stepCardSlide(1)}
                  disabled={cardSlideIdx >= maxCardSlideIdx}
                  aria-label="Next credit card"
                  className="w-8 h-8 rounded-full bg-white text-zinc-800 border border-zinc-200 flex items-center justify-center disabled:opacity-40 hover:bg-zinc-50 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate('cards')}
              className="text-xs font-semibold text-[#F95B1A] hover:underline whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Open Register</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          className="overflow-hidden relative w-full select-none"
          onTouchStart={handleCardTouchStart}
          onTouchMove={handleCardTouchMove}
          onTouchEnd={handleCardTouchEnd}
        >
          <div
            className={`flex ${dragPx === 0 ? 'transition-transform duration-200 ease-out' : ''}`}
            style={{
              transform: `translateX(calc(-${cardSlideIdx * (100 / visibleCards)}% + ${dragPx}px))`,
            }}
          >
            {scopedCards.map((card) => {
              const holder = familyMembers.find((m) => m.id === card.holderId);
              const ob = obligations.find(
                (o) =>
                  o.instrumentType === 'credit_card' &&
                  o.instrumentId === card.id &&
                  o.billingMonth === activePeriod
              );
              const stmt =
                monthlyStatements.find(
                  (s) =>
                    (ob?.statementId && s.id === ob.statementId) ||
                    (s.cardId === card.id && s.statementPeriodKey === activePeriod)
                ) || null;
              const availableLimit =
                card.creditLimit !== null && card.currentOutstanding !== null
                  ? Math.max(0, card.creditLimit - card.currentOutstanding)
                  : card.creditLimit;

              return (
                <div
                  key={card.id}
                  className="shrink-0 sm:px-1.5"
                  style={{ width: `${100 / visibleCards}%` }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (didSwipeRef.current) {
                        didSwipeRef.current = false;
                        return;
                      }
                      onSelectCardFromDashboard(card.id);
                    }}
                    className="w-full h-full text-left rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-white hover:border-zinc-300 transition-colors p-4 flex flex-col justify-between gap-3 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: card.colorHex }}
                          />
                          <span className="font-display text-sm font-semibold text-zinc-900 truncate">
                            {card.cardName}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-500 mt-0.5 truncate">
                          {card.bankName} · {holder ? holder.name : 'Unassigned'}
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-zinc-500 tabular-nums shrink-0">
                        {card.lastFour ? `••${card.lastFour}` : '—'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-zinc-200/80">
                      <div className="min-w-0">
                        <div className="text-[11px] text-zinc-500">Statement Bill</div>
                        <div className="font-mono font-semibold text-zinc-900 tabular-nums truncate">
                          {stmt ? formatINRPrecise(stmt.totalStatementAmount) : 'No bill'}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] text-zinc-500">Available Limit</div>
                        <div className="font-mono text-zinc-700 tabular-nums truncate">
                          {availableLimit !== null
                            ? formatINRPrecise(availableLimit)
                            : 'Not set'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 gap-2">
                      <span className="text-zinc-500 tabular-nums truncate">
                        {ob ? `Due ${formatDateDisplay(ob.dueDate)}` : 'No bill due'}
                      </span>
                      {ob ? (
                        <StatusLabel status={ob.status} />
                      ) : (
                        <span className="text-[11px] text-zinc-400 shrink-0">Add statement</span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* QUICK PAYMENT + RECENT TRANSACTIONS ROW */}
      <div
        id="quick-payment-section"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
      >
        {/* Quick Payment Entry */}
        <section className="lg:col-span-5 glossy-card rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4 min-w-0">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Quick Payment Entry
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Confirm a card bill or loan EMI directly into the transaction ledger.
            </p>
          </div>

          {pendingObligations.length === 0 ? (
            <div className="border border-dashed border-zinc-200 rounded-xl p-6 text-center space-y-2.5 my-2">
              <CalendarClock className="w-7 h-7 text-zinc-400 mx-auto" />
              <div className="text-sm font-medium text-zinc-800">
                No pending payment obligations
              </div>
              <p className="text-xs text-zinc-500">
                Add a credit card statement (e.g. December 2026 bill) or personal loan to track obligations.
              </p>
            </div>
          ) : (
            <form onSubmit={handleQuickPaySubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Select Card Bill or Loan EMI
                </label>
                <select
                  value={selectedObligationId}
                  onChange={(e) => handleSelectObligation(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-zinc-300 rounded-xl bg-white"
                >
                  <option value="">Choose pending obligation...</option>
                  {pendingObligations.map((ob) => {
                    const owner = familyMembers.find((m) => m.id === ob.holderId);
                    const rem = round2(ob.expectedAmount - ob.actualPaidAmount);
                    return (
                      <option key={ob.id} value={ob.id}>
                        {ob.paymentName} ({owner ? owner.shortCode : 'Unassigned'}) —{' '}
                        {formatDateDisplay(ob.dueDate)} · {formatINRPrecise(rem)}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Full due default"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Source Bank Account
                  </label>
                  <select
                    value={payBankId}
                    onChange={(e) => setPayBankId(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-zinc-300 rounded-xl bg-white"
                  >
                    <option value="">Select bank account...</option>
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
                    Reference / Notes
                  </label>
                  <input
                    type="text"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="Optional reference"
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-xl"
                  />
                </div>
              </div>

              {payFeedback && (
                <div
                  className={`p-2.5 rounded-xl text-xs border ${
                    payFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {payFeedback.msg}
                </div>
              )}

              <button
                type="submit"
                disabled={!selectedObligation || submittingPay}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-full glossy-btn-dark disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submittingPay ? 'Recording...' : 'Confirm Payment'}</span>
              </button>
            </form>
          )}
        </section>

        {/* Recent Transactions Table */}
        <section className="lg:col-span-7 glossy-card rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-900">
                Recent Transactions
              </h2>
              <p className="text-xs text-zinc-500">
                Verified payments recorded in your local ledger.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial min-w-[140px]">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={txnSearch}
                  onChange={(e) => setTxnSearch(e.target.value)}
                  className="w-full sm:w-40 pl-8 pr-3 py-1.5 text-xs border border-zinc-300 rounded-full focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setTxnSortField('date');
                  setTxnSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                }}
                className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-full bg-white hover:bg-zinc-50 cursor-pointer whitespace-nowrap"
              >
                Date {txnSortField === 'date' ? (txnSortDir === 'desc' ? '↓' : '↑') : ''}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTxnSortField('amount');
                  setTxnSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                }}
                className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-full bg-white hover:bg-zinc-50 cursor-pointer whitespace-nowrap"
              >
                Amount {txnSortField === 'amount' ? (txnSortDir === 'desc' ? '↓' : '↑') : ''}
              </button>
            </div>
          </div>

          {/* Mobile Card List (< sm) */}
          <div className="sm:hidden divide-y divide-zinc-100">
            {recentTransactions.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 flex flex-col items-center gap-1.5">
                <CreditCardIcon className="w-6 h-6 text-zinc-300" />
                <span>No transactions recorded yet for this ledger.</span>
              </div>
            ) : (
              recentTransactions.map((t) => {
                const member = familyMembers.find((m) => m.id === t.holderId);
                return (
                  <div key={t.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-900 truncate">
                        {t.instrumentName}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                        {member ? member.shortCode : '—'} · {formatDateDisplay(t.transactionDate)} · {t.sourceBankAccountLabel}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <div className="font-mono font-semibold text-zinc-900 tabular-nums">
                        {formatINRPrecise(t.amount)}
                      </div>
                      <StatusLabel status="Paid" />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table (>= sm) */}
          <div className="hidden sm:block overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500">
                  <th className="py-2.5 px-3 font-medium">Instrument</th>
                  <th className="py-2.5 px-3 font-medium">Member</th>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Source Bank</th>
                  <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {recentTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-zinc-500">
                      <div className="flex flex-col items-center gap-1.5">
                        <CreditCardIcon className="w-6 h-6 text-zinc-300" />
                        <span>
                          No transactions recorded yet for this ledger.
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  recentTransactions.map((t) => {
                    const member = familyMembers.find((m) => m.id === t.holderId);
                    return (
                      <tr key={t.id} className="hover:bg-zinc-50">
                        <td className="py-2.5 px-3 font-medium text-zinc-900">
                          <div>{t.instrumentName}</div>
                          <div className="text-[11px] font-mono text-zinc-400">
                            {t.id}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-zinc-700">
                          {member ? member.shortCode : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-zinc-600 tabular-nums whitespace-nowrap">
                          {formatDateDisplay(t.transactionDate)}
                        </td>
                        <td className="py-2.5 px-3 text-zinc-600">
                          {t.sourceBankAccountLabel}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                          {formatINRPrecise(t.amount)}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusLabel status="Paid" />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};

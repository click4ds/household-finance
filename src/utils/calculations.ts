import { EmiScheduleItem, LoanCostAnalysis, PersonalLoan } from '../types/finance';

export const APP_START_PERIOD = '2027-01';

export function formatINR(
  value: number | null | undefined,
  options: { decimals?: number; unavailableText?: string } = {}
): string {
  const { decimals = 0, unavailableText = '—' } = options;
  if (value === null || value === undefined || Number.isNaN(value)) {
    return unavailableText;
  }
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return value < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatINRPrecise(value: number | null | undefined): string {
  return formatINR(value, { decimals: 2 });
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatPeriodLabel(periodKey: string): string {
  const [yStr, mStr] = periodKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return periodKey;
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function formatShortPeriodLabel(periodKey: string): string {
  const [yStr, mStr] = periodKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return periodKey;
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

export function formatDateDisplay(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function addMonthsToDate(isoDate: string, monthsToAdd: number, targetDay?: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const baseMonthIndex = (m - 1) + monthsToAdd;
  const targetYear = y + Math.floor(baseMonthIndex / 12);
  const targetMonth = ((baseMonthIndex % 12) + 12) % 12;
  const desiredDay = targetDay ?? d;
  const lastDayOfMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(desiredDay, lastDayOfMonth);
  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

export function addMonthsToPeriod(periodKey: string, delta: number): string {
  const [y, m] = periodKey.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + delta;
  const newYear = Math.floor(totalMonths / 12);
  const newMonth = (totalMonths % 12) + 1;
  return `${newYear}-${String(newMonth).padStart(2, '0')}`;
}

export function getPeriodRange(startPeriod: string, count: number): string[] {
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(addMonthsToPeriod(startPeriod, i));
  }
  return result;
}

export function isValidIsoDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function buildDateInPeriod(periodKey: string, dayOfMonth: number): string {
  const [y, m] = periodKey.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const clamped = Math.max(1, Math.min(dayOfMonth, lastDay));
  return `${y}-${String(m).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

/**
 * Standard reducing-balance monthly EMI calculation.
 */
export function calculateReducingBalanceEMI(
  principal: number,
  annualRatePercent: number,
  totalEmis: number
): number {
  if (principal <= 0 || totalEmis <= 0) return 0;
  if (annualRatePercent <= 0) return round2(principal / totalEmis);
  const r = annualRatePercent / 12 / 100;
  const factor = Math.pow(1 + r, totalEmis);
  const emi = (principal * r * factor) / (factor - 1);
  return round2(emi);
}

/**
 * Generates deterministic EMI schedule items for a Personal Loan.
 * Distinguishes contractual reducing-balance principal/interest breakdown rather than assuming equal principal.
 * When interest rate is missing or flat-rate is specified, preserves transparency.
 */
export function generateLoanEmiSchedule(loan: PersonalLoan): EmiScheduleItem[] {
  const schedule: EmiScheduleItem[] = [];
  const totalEmis = Math.max(1, loan.totalEmis);
  const startDate = isValidIsoDate(loan.firstEmiDate)
    ? loan.firstEmiDate
    : addMonthsToDate(loan.commencementDate, 1, loan.emiDueDay);

  const dueDay = loan.emiDueDay || Number(startDate.split('-')[2]) || 5;
  const monthlyRate =
    loan.interestRateAnnual !== null && loan.interestRateAnnual > 0
      ? loan.interestRateAnnual / 12 / 100
      : null;

  let remainingPrincipal = loan.sanctionedAmount;

  for (let i = 1; i <= totalEmis; i++) {
    const dueDate = addMonthsToDate(startDate, i - 1, dueDay);
    const billingMonth = dueDate.slice(0, 7);
    const isPreAppPaid = i <= (loan.emisAlreadyPaidBeforeApp || 0);

    let interestComponent: number | null = null;
    let principalComponent: number | null = null;
    let openingPrincipal: number | null = null;
    let closingPrincipal: number | null = null;

    if (loan.interestMethod === 'reducing' && monthlyRate !== null && loan.sanctionedAmount > 0) {
      openingPrincipal = round2(remainingPrincipal);
      const interest = round2(remainingPrincipal * monthlyRate);
      let principalPaid = round2(loan.emiAmount - interest);
      if (i === totalEmis || principalPaid > remainingPrincipal) {
        principalPaid = round2(remainingPrincipal);
      }
      if (principalPaid < 0) principalPaid = 0;
      interestComponent = interest;
      principalComponent = principalPaid;
      remainingPrincipal = Math.max(0, round2(remainingPrincipal - principalPaid));
      closingPrincipal = remainingPrincipal;
    } else if (loan.interestMethod === 'flat' && loan.interestRateAnnual !== null && loan.sanctionedAmount > 0) {
      openingPrincipal = round2(remainingPrincipal);
      const totalFlatInterest = round2(
        loan.sanctionedAmount * (loan.interestRateAnnual / 100) * (loan.tenureMonths / 12)
      );
      interestComponent = round2(totalFlatInterest / totalEmis);
      principalComponent = round2(Math.max(0, loan.emiAmount - interestComponent));
      remainingPrincipal = Math.max(0, round2(remainingPrincipal - principalComponent));
      closingPrincipal = remainingPrincipal;
    }

    schedule.push({
      id: `${loan.id}__emi__${String(i).padStart(3, '0')}`,
      loanId: loan.id,
      installmentNumber: i,
      dueDate,
      billingMonth,
      emiAmount: round2(loan.emiAmount),
      principalComponent,
      interestComponent,
      openingPrincipal,
      closingPrincipal,
      isContractual: monthlyRate !== null,
      status: isPreAppPaid ? 'Paid' : 'Upcoming',
      paidAmount: isPreAppPaid ? round2(loan.emiAmount) : 0,
      paidDate: isPreAppPaid ? dueDate : null,
      sourceBankAccountId: loan.linkedBankAccountId,
      transactionId: null,
    });
  }

  return schedule;
}

/**
 * Exact XIRR solver using Newton-Raphson + bisection fallback on actual cashflow dates.
 * Returns annualized effective rate in percentage (e.g., 14.85 for 14.85% p.a.).
 */
export function computeXIRR(
  cashFlows: Array<{ date: string; amount: number }>
): number | null {
  if (cashFlows.length < 2) return null;
  const hasPositive = cashFlows.some((c) => c.amount > 0);
  const hasNegative = cashFlows.some((c) => c.amount < 0);
  if (!hasPositive || !hasNegative) return null;

  const parsed = cashFlows.map((c) => ({
    time: new Date(`${c.date}T00:00:00Z`).getTime(),
    amount: c.amount,
  }));
  if (parsed.some((p) => Number.isNaN(p.time))) return null;

  const t0 = parsed[0].time;
  const years = parsed.map((p) => (p.time - t0) / (365 * 24 * 60 * 60 * 1000));

  const npv = (rate: number): number => {
    if (rate <= -0.999999) return Number.POSITIVE_INFINITY;
    let sum = 0;
    for (let i = 0; i < parsed.length; i++) {
      sum += parsed[i].amount / Math.pow(1 + rate, years[i]);
    }
    return sum;
  };

  const dNpv = (rate: number): number => {
    let sum = 0;
    for (let i = 0; i < parsed.length; i++) {
      if (years[i] === 0) continue;
      sum -= (years[i] * parsed[i].amount) / Math.pow(1 + rate, years[i] + 1);
    }
    return sum;
  };

  // Newton-Raphson attempts from multiple seeds
  for (const seed of [0.12, 0.18, 0.08, 0.25, 0.4]) {
    let r = seed;
    for (let iter = 0; iter < 60; iter++) {
      const f = npv(r);
      if (Math.abs(f) < 1e-6) {
        return round2(r * 100);
      }
      const df = dNpv(r);
      if (!Number.isFinite(df) || Math.abs(df) < 1e-12) break;
      const next = r - f / df;
      if (!Number.isFinite(next) || next <= -0.99 || next > 50) break;
      if (Math.abs(next - r) < 1e-7) {
        return round2(next * 100);
      }
      r = next;
    }
  }

  // Bisection fallback in [-0.5, 5.0]
  let low = -0.5;
  let high = 5.0;
  let fLow = npv(low);
  const fHigh = npv(high);
  if (fLow * fHigh > 0) return null;

  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-6) return round2(mid * 100);
    if (fLow * fMid <= 0) {
      high = mid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }

  return round2(((low + high) / 2) * 100);
}

/**
 * Detailed Personal Loan Cost, Interest, Taxes & APR Analysis.
 * Never classifies principal repayment as interest.
 * Never invents missing APR inputs.
 */
export function analyzePersonalLoan(
  loan: PersonalLoan,
  schedule: EmiScheduleItem[]
): LoanCostAnalysis {
  const sanctionedPrincipal = round2(loan.sanctionedAmount);
  const processingFee = round2(loan.processingFee || 0);
  const gstTaxes = round2(loan.gstTaxes || 0);
  const insuranceCharges = round2(loan.insuranceCharges || 0);
  const otherMandatoryCharges = round2(loan.otherMandatoryCharges || 0);
  const totalFeesAndTaxes = round2(
    processingFee + gstTaxes + insuranceCharges + otherMandatoryCharges
  );

  const totalEmiPayable =
    schedule.length > 0
      ? round2(schedule.reduce((acc, row) => acc + row.emiAmount, 0))
      : round2(loan.emiAmount * loan.totalEmis);

  const totalPrincipalRepayment = sanctionedPrincipal;
  const totalInterestPayable = round2(Math.max(0, totalEmiPayable - sanctionedPrincipal));

  const netDisbursedAmount =
    loan.netDisbursedAmount !== null && loan.netDisbursedAmount > 0
      ? round2(loan.netDisbursedAmount)
      : loan.feesDeductedFromDisbursement && sanctionedPrincipal > 0
      ? round2(Math.max(0, sanctionedPrincipal - totalFeesAndTaxes))
      : null;

  // Total borrowing cost = Interest + Processing Fee + GST + Insurance + Other Mandatory Charges
  const totalBorrowingCost = round2(totalInterestPayable + totalFeesAndTaxes);

  // Total amount payable over tenure = Principal + Total Borrowing Cost
  // If fees were deducted from disbursement, borrower still repays sanctionedPrincipal via EMIs + bears deducted fees
  const totalAmountPayable = loan.feesDeductedFromDisbursement
    ? round2(totalEmiPayable + totalFeesAndTaxes)
    : round2(totalEmiPayable + totalFeesAndTaxes);

  const missingFieldsForApr: string[] = [];
  if (!sanctionedPrincipal || sanctionedPrincipal <= 0) {
    missingFieldsForApr.push('Sanctioned loan amount');
  }
  if (netDisbursedAmount === null || netDisbursedAmount <= 0) {
    missingFieldsForApr.push('Net disbursed amount');
  }
  if (!loan.emiAmount || loan.emiAmount <= 0) {
    missingFieldsForApr.push('EMI amount');
  }
  if (!loan.totalEmis || loan.totalEmis <= 0) {
    missingFieldsForApr.push('Number of instalments');
  }
  if (!isValidIsoDate(loan.commencementDate)) {
    missingFieldsForApr.push('Loan commencement / disbursement date');
  }
  if (!isValidIsoDate(loan.firstEmiDate)) {
    missingFieldsForApr.push('First EMI date');
  }

  const cashFlows: Array<{ date: string; amount: number; label: string }> = [];
  let calculatedApr: number | null = null;
  let aprStatus: 'calculated' | 'insufficient_data' = 'insufficient_data';
  let aprExplanation = '';

  if (missingFieldsForApr.length === 0 && netDisbursedAmount !== null) {
    // Initial inflow at disbursement: if fees were paid separately (not deducted from net disbursement),
    // net cash received by borrower is netDisbursedAmount - totalFeesAndTaxes
    const initialInflow = loan.feesDeductedFromDisbursement
      ? netDisbursedAmount
      : round2(netDisbursedAmount - totalFeesAndTaxes);

    cashFlows.push({
      date: loan.commencementDate,
      amount: initialInflow,
      label: loan.feesDeductedFromDisbursement
        ? `Net loan proceeds disbursed (after upfront fees/taxes of ${formatINRPrecise(totalFeesAndTaxes)})`
        : `Disbursement (${formatINRPrecise(netDisbursedAmount)}) net of separately paid charges (${formatINRPrecise(totalFeesAndTaxes)})`,
    });

    const activeSchedule =
      schedule.length === loan.totalEmis ? schedule : generateLoanEmiSchedule(loan);
    for (const row of activeSchedule) {
      cashFlows.push({
        date: row.dueDate,
        amount: -round2(row.emiAmount),
        label: `EMI #${row.installmentNumber}`,
      });
    }

    calculatedApr = computeXIRR(cashFlows);
    if (calculatedApr !== null) {
      aprStatus = 'calculated';
      if (loan.disclosedApr !== null) {
        const diff = round2(calculatedApr - loan.disclosedApr);
        if (Math.abs(diff) < 0.15) {
          aprExplanation = `Calculated effective XIRR APR (${calculatedApr.toFixed(2)}% p.a.) aligns closely with the KFS disclosed APR (${loan.disclosedApr.toFixed(2)}% p.a.).`;
        } else {
          aprExplanation = `Calculated effective XIRR APR (${calculatedApr.toFixed(2)}% p.a.) differs from KFS disclosed APR (${loan.disclosedApr.toFixed(2)}% p.a.) by ${diff > 0 ? '+' : ''}${diff.toFixed(2)}% due to exact disbursement-to-first-EMI day-count timing, compounding convention (daily XIRR vs monthly IRR), or upfront fee/GST/insurance inclusion.`;
        }
      } else {
        aprExplanation = `No APR was disclosed in the KFS; effective annualized cost (${calculatedApr.toFixed(2)}% p.a.) is computed via XIRR over actual disbursement and EMI dates.`;
      }
    } else {
      aprExplanation = 'Cash flows did not converge to a valid XIRR rate. Please verify disbursement amount and EMI figures.';
    }
  } else {
    aprExplanation = `Insufficient verified data to compute reliable XIRR APR. Missing: ${missingFieldsForApr.join(', ')}.`;
  }

  const aprDifference =
    calculatedApr !== null && loan.disclosedApr !== null
      ? round2(calculatedApr - loan.disclosedApr)
      : null;

  return {
    sanctionedPrincipal,
    netDisbursedAmount,
    totalEmiPayable,
    totalPrincipalRepayment,
    totalInterestPayable,
    processingFee,
    gstTaxes,
    insuranceCharges,
    otherMandatoryCharges,
    totalFeesAndTaxes,
    totalBorrowingCost,
    totalAmountPayable,
    disclosedApr: loan.disclosedApr,
    calculatedApr,
    aprDifference,
    aprExplanation,
    aprStatus,
    missingFieldsForApr,
    cashFlows,
  };
}

export type FamilyMemberId = 'kk' | 'ds' | 'ns';
export type ScopeFilter = 'all' | FamilyMemberId;

export type NavSection =
  | 'dashboard'
  | 'family'
  | 'cards'
  | 'loans'
  | 'banks'
  | 'payments'
  | 'transactions'
  | 'rewards'
  | 'reports'
  | 'settings';

export type PaymentStatus =
  | 'Upcoming'
  | 'Due'
  | 'Overdue'
  | 'Paid'
  | 'Partially Paid'
  | 'Cancelled';

export type InstrumentType = 'credit_card' | 'personal_loan';

export interface FamilyMember {
  id: FamilyMemberId;
  name: string;
  shortCode: 'KK' | 'DS' | 'NS';
  roleLabel: string;
  accentColor: string;
}

export interface CreditCard {
  id: string;
  cardName: string;
  bankName: string;
  holderId: FamilyMemberId | null; // null = unassigned
  lastFour: string;
  colorHex: string;
  creditLimit: number | null;
  currentOutstanding: number | null;
  statementGenDay: number | null; // 1-31
  paymentDueDay: number | null; // 1-31
  billingCycle: string;
  defaultPaymentBankId: string | null;
  rewardPointsBalance: number | null;
  rewardExpiryDate: string | null; // YYYY-MM-DD or null
  rewardExpiryDisclosed: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalLoan {
  id: string;
  loanName: string;
  lenderName: string;
  borrowerId: FamilyMemberId;
  loanAccountRef: string;
  sanctionedAmount: number;
  netDisbursedAmount: number | null;
  commencementDate: string; // YYYY-MM-DD
  firstEmiDate: string; // YYYY-MM-DD
  finalEmiDate: string; // YYYY-MM-DD
  maturityDate: string; // YYYY-MM-DD
  tenureMonths: number;
  totalEmis: number;
  emisAlreadyPaidBeforeApp: number;
  emiAmount: number;
  emiDueDay: number; // 1-31
  repaymentFrequency: 'Monthly' | 'Quarterly' | 'Weekly';
  interestRateAnnual: number | null;
  interestMethod: 'reducing' | 'flat' | 'unknown';
  disclosedApr: number | null;
  calculatedApr: number | null;
  aprStatusMessage: string;
  processingFee: number;
  gstTaxes: number;
  insuranceCharges: number;
  otherMandatoryCharges: number;
  feesDeductedFromDisbursement: boolean;
  totalRepaymentAmount: number | null;
  penalCharges: string;
  prepaymentCharges: string;
  linkedBankAccountId: string | null;
  kfsDocumentId: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BankAccount {
  id: string;
  bankName: string;
  holderId: FamilyMemberId;
  nickname: string;
  accountType: 'Savings' | 'Salary' | 'Current' | 'Joint';
  lastFour: string;
  openingBalance: number | null;
  currentBalance: number | null;
  currency: 'INR';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MonthlyStatement {
  id: string;
  cardId: string;
  holderId: FamilyMemberId | null;
  statementPeriodKey: string; // YYYY-MM
  statementPeriodLabel: string;
  statementDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  previousBalance: number | null;
  newTransactionsAmount: number | null;
  paymentsAndCredits: number | null;
  totalStatementAmount: number;
  totalOutstandingAmount: number | null;
  minimumAmountDue: number | null;
  rewardPointsEarned: number | null;
  availableRewardPoints: number | null;
  redeemedPoints: number | null;
  expiringPoints: number | null;
  rewardExpiryDate: string | null;
  rewardExpiryDisclosed: boolean;
  expectedBankAccountId: string | null;
  pdfDocumentId: string | null;
  verified: boolean;
  createdAt: string;
}

export interface EmiScheduleItem {
  id: string;
  loanId: string;
  installmentNumber: number;
  dueDate: string; // YYYY-MM-DD
  billingMonth: string; // YYYY-MM
  emiAmount: number;
  principalComponent: number | null;
  interestComponent: number | null;
  openingPrincipal: number | null;
  closingPrincipal: number | null;
  isContractual: boolean;
  status: PaymentStatus;
  paidAmount: number;
  paidDate: string | null;
  sourceBankAccountId: string | null;
  transactionId: string | null;
}

export interface PaymentObligation {
  id: string;
  billingMonth: string; // YYYY-MM
  instrumentType: InstrumentType;
  instrumentId: string; // cardId or loanId
  statementId: string | null;
  emiScheduleId: string | null;
  paymentName: string;
  holderId: FamilyMemberId | null;
  dueDate: string; // YYYY-MM-DD
  expectedAmount: number;
  minimumDueReference: number | null;
  actualPaidAmount: number;
  expectedBankAccountId: string | null;
  status: PaymentStatus;
  lastPaymentDate: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string; // e.g., TXN-202701-0001
  transactionDate: string; // YYYY-MM-DD
  billingMonth: string; // YYYY-MM
  instrumentType: InstrumentType;
  instrumentId: string;
  instrumentName: string;
  holderId: FamilyMemberId | null;
  transactionType:
    | 'Credit Card Bill Payment'
    | 'Custom Card Payment'
    | 'Personal Loan EMI';
  amount: number;
  sourceBankAccountId: string | null;
  sourceBankAccountLabel: string;
  obligationId: string;
  statementId: string | null;
  loanId: string | null;
  emiScheduleId: string | null;
  notes: string;
  createdAt: string;
}

export interface RewardPointsEntry {
  id: string;
  cardId: string;
  holderId: FamilyMemberId | null;
  statementId: string | null;
  asOfDate: string;
  availablePoints: number | null;
  earnedPoints: number | null;
  redeemedPoints: number | null;
  expiringPoints: number | null;
  expirationDate: string | null;
  expiryDisclosed: boolean;
  sourceLabel: string;
  createdAt: string;
}

export interface PdfDocumentRecord {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  docType: 'cc_statement' | 'loan_kfs';
  relatedId: string | null;
  uploadedAt: string;
  dataBase64: string;
  extractedTextSample: string;
  extractionMethod: 'pdfjs' | 'ocr';
}

export interface MonthlySnapshot {
  id: string; // YYYY-MM
  billingMonth: string; // YYYY-MM
  closedAt: string;
  totalExpected: number;
  totalActualPaid: number;
  totalOutstanding: number;
  completedCount: number;
  pendingCount: number;
  overrideUsed: boolean;
  overrideReason: string;
  memberBreakdown: Array<{
    holderId: FamilyMemberId | 'unassigned';
    memberName: string;
    expected: number;
    paid: number;
    outstanding: number;
  }>;
  obligationSnapshots: Array<{
    obligationId: string;
    paymentName: string;
    instrumentType: InstrumentType;
    holderId: FamilyMemberId | null;
    dueDate: string;
    expectedAmount: number;
    actualPaidAmount: number;
    status: PaymentStatus;
  }>;
}

export interface AppSettings {
  id: 'app_settings';
  startPeriod: string; // '2027-01'
  activePeriod: string; // '2027-01'
  currency: 'INR';
  activeScope: ScopeFilter;
  lastBackupAt: string | null;
  dbVersion: number;
}

export interface LoanCostAnalysis {
  sanctionedPrincipal: number;
  netDisbursedAmount: number | null;
  totalEmiPayable: number;
  totalPrincipalRepayment: number;
  totalInterestPayable: number;
  processingFee: number;
  gstTaxes: number;
  insuranceCharges: number;
  otherMandatoryCharges: number;
  totalFeesAndTaxes: number;
  totalBorrowingCost: number;
  totalAmountPayable: number;
  disclosedApr: number | null;
  calculatedApr: number | null;
  aprDifference: number | null;
  aprExplanation: string;
  aprStatus: 'calculated' | 'insufficient_data';
  missingFieldsForApr: string[];
  cashFlows: Array<{ date: string; amount: number; label: string }>;
}

export interface ExtractedCardStatement {
  cardholderName: string;
  lastFour: string;
  bankName: string;
  statementDate: string;
  statementPeriodStart: string;
  statementPeriodEnd: string;
  statementPeriodKey: string;
  totalOutstandingAmount: number | null;
  totalStatementAmount: number | null;
  minimumAmountDue: number | null;
  paymentDueDate: string;
  previousBalance: number | null;
  newTransactionsAmount: number | null;
  paymentsAndCredits: number | null;
  rewardPointsEarned: number | null;
  availableRewardPoints: number | null;
  redeemedPoints: number | null;
  expiringPoints: number | null;
  rewardExpiryDate: string;
  rewardExpiryDisclosed: boolean;
  extractionMethod: 'pdfjs' | 'ocr';
  rawText: string;
  confidenceNotes: string[];
}

export interface ExtractedKfsLoan {
  lenderName: string;
  borrowerName: string;
  loanAccountRef: string;
  sanctionedAmount: number | null;
  netDisbursedAmount: number | null;
  tenureMonths: number | null;
  totalEmis: number | null;
  emiAmount: number | null;
  repaymentFrequency: 'Monthly' | 'Quarterly' | 'Weekly';
  interestRateAnnual: number | null;
  interestMethod: 'reducing' | 'flat' | 'unknown';
  disclosedApr: number | null;
  processingFee: number | null;
  gstTaxes: number | null;
  insuranceCharges: number | null;
  otherMandatoryCharges: number | null;
  totalRepaymentAmount: number | null;
  commencementDate: string;
  firstEmiDate: string;
  finalEmiDate: string;
  penalCharges: string;
  prepaymentCharges: string;
  extractionMethod: 'pdfjs' | 'ocr';
  rawText: string;
  confidenceNotes: string[];
}

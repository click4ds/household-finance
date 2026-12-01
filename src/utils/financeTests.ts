import {
  addMonthsToPeriod,
  analyzePersonalLoan,
  calculateReducingBalanceEMI,
  computeXIRR,
  generateLoanEmiSchedule,
  round2,
} from './calculations';
import {
  BackupArchive,
  closeMonthlyPaymentCycle,
  determineObligationStatus,
} from '../db/database';
import {
  createVaultMetaWithKey,
  decryptBackupArchive,
  decryptStoreRecord,
  encryptBackupArchive,
  encryptStoreRecord,
  verifyPasskeyAgainstMeta,
} from '../db/cryptoVault';
import {
  FamilyMember,
  PaymentObligation,
  PersonalLoan,
} from '../types/finance';

export interface TestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  details: string;
}

export async function runFinancialVerificationTests(): Promise<TestCaseResult[]> {
  const results: TestCaseResult[] = [];

  // 1. Reducing Balance EMI Accuracy
  const emi = calculateReducingBalanceEMI(500000, 12, 24);
  const emiExpected = 23536.74;
  results.push({
    id: 'test-emi-math',
    name: 'Reducing-Balance EMI Formula (₹5,00,000 @ 12% p.a. / 24m)',
    passed: Math.abs(emi - emiExpected) < 0.05,
    details: `Calculated ₹${emi.toFixed(2)} (expected ₹${emiExpected.toFixed(2)})`,
  });

  // 2. Amortization Principal vs Interest Separation
  const sampleLoan: PersonalLoan = {
    id: 'test_loan_1',
    loanName: 'Verification Test Loan',
    lenderName: 'HDFC Bank',
    borrowerId: 'ds',
    loanAccountRef: 'TEST-001',
    sanctionedAmount: 500000,
    netDisbursedAmount: 488200, // 10,000 fee + 1,800 GST deducted upfront
    commencementDate: '2027-01-01',
    firstEmiDate: '2027-02-01',
    finalEmiDate: '2029-01-01',
    maturityDate: '2029-01-01',
    tenureMonths: 24,
    totalEmis: 24,
    emisAlreadyPaidBeforeApp: 0,
    emiAmount: emi,
    emiDueDay: 1,
    repaymentFrequency: 'Monthly',
    interestRateAnnual: 12,
    interestMethod: 'reducing',
    disclosedApr: null,
    calculatedApr: null,
    aprStatusMessage: '',
    processingFee: 10000,
    gstTaxes: 1800,
    insuranceCharges: 0,
    otherMandatoryCharges: 0,
    feesDeductedFromDisbursement: true,
    totalRepaymentAmount: null,
    penalCharges: '',
    prepaymentCharges: '',
    linkedBankAccountId: null,
    kfsDocumentId: null,
    notes: '',
    createdAt: '2027-01-01T00:00:00Z',
    updatedAt: '2027-01-01T00:00:00Z',
  };

  const schedule = generateLoanEmiSchedule(sampleLoan);
  const totalPrincipalFromSchedule = round2(
    schedule.reduce((s, row) => s + (row.principalComponent || 0), 0)
  );
  const analysis = analyzePersonalLoan(sampleLoan, schedule);

  results.push({
    id: 'test-amortization-sum',
    name: 'Amortization Principal Sum Matches Sanctioned Principal',
    passed: Math.abs(totalPrincipalFromSchedule - 500000) < 1,
    details: `Schedule principal sum: ₹${totalPrincipalFromSchedule.toFixed(2)} vs ₹5,00,000.00`,
  });

  results.push({
    id: 'test-cost-separation',
    name: 'Interest vs Principal vs Fees & Taxes Separation',
    passed:
      analysis.totalPrincipalRepayment === 500000 &&
      analysis.totalFeesAndTaxes === 11800 &&
      analysis.totalInterestPayable > 64000 &&
      analysis.totalBorrowingCost === round2(analysis.totalInterestPayable + 11800),
    details: `Principal: ₹${analysis.totalPrincipalRepayment}, Interest: ₹${analysis.totalInterestPayable}, Fees+GST: ₹${analysis.totalFeesAndTaxes}`,
  });

  // 3. XIRR Effective APR Accuracy (with upfront fee, APR must exceed nominal 12% rate)
  results.push({
    id: 'test-xirr-apr',
    name: 'XIRR Effective APR Exceeds Nominal Rate Due to Upfront Fees',
    passed:
      analysis.aprStatus === 'calculated' &&
      analysis.calculatedApr !== null &&
      analysis.calculatedApr > 14 &&
      analysis.calculatedApr < 17,
    details: `Calculated XIRR APR: ${analysis.calculatedApr?.toFixed(2)}% p.a. (nominal 12.00% + upfront fees)`,
  });

  // 4. Insufficient Data APR Guard (Must NOT invent values)
  const incompleteLoan: PersonalLoan = {
    ...sampleLoan,
    netDisbursedAmount: null,
    feesDeductedFromDisbursement: false,
  };
  const incompleteAnalysis = analyzePersonalLoan(incompleteLoan, schedule);
  results.push({
    id: 'test-apr-missing-guard',
    name: 'Missing Disbursed Amount Guard Prevents Fabricated APR',
    passed:
      incompleteAnalysis.aprStatus === 'insufficient_data' &&
      incompleteAnalysis.calculatedApr === null &&
      incompleteAnalysis.missingFieldsForApr.includes('Net disbursed amount'),
    details: `Status: ${incompleteAnalysis.aprStatus}; Missing: ${incompleteAnalysis.missingFieldsForApr.join(', ')}`,
  });

  // 5. XIRR Exact Known Benchmark (₹1,00,000 lent for 1 year, repaid ₹1,12,000 -> 12.00%)
  const benchmarkXirr = computeXIRR([
    { date: '2027-01-01', amount: 100000 },
    { date: '2028-01-01', amount: -112000 },
  ]);
  results.push({
    id: 'test-xirr-benchmark',
    name: 'XIRR Benchmark Exact Convergence (12.00% p.a.)',
    passed: benchmarkXirr !== null && Math.abs(benchmarkXirr - 12) < 0.05,
    details: `Computed XIRR: ${benchmarkXirr?.toFixed(2)}% (expected 12.00%)`,
  });

  // 6. Deterministic EMI Schedule IDs (Duplicate Prevention)
  const schedule2 = generateLoanEmiSchedule(sampleLoan);
  const identicalIds = schedule.every((item, idx) => item.id === schedule2[idx].id);
  results.push({
    id: 'test-deterministic-emi-ids',
    name: 'Deterministic EMI IDs Prevent Duplicate Obligations Across Reloads',
    passed: identicalIds && schedule.length === 24,
    details: `Generated ${schedule.length} deterministic IDs (${schedule[0].id} ... ${schedule[23].id})`,
  });

  // 7. Paid All Manual Verification Guard
  const testMembers: FamilyMember[] = [
    { id: 'kk', name: 'Kanwaljit Kaur', shortCode: 'KK', roleLabel: 'Member', accentColor: '#7C3AED' },
    { id: 'ds', name: 'Dharminder Singh', shortCode: 'DS', roleLabel: 'Member', accentColor: '#2563EB' },
    { id: 'ns', name: 'Nirmal Singh', shortCode: 'NS', roleLabel: 'Member', accentColor: '#0D9488' },
  ];
  const unpaidObligation: PaymentObligation = {
    id: 'ob_test_1',
    billingMonth: '2027-01',
    instrumentType: 'credit_card',
    instrumentId: 'cc_ns_hdfc_1828',
    statementId: 'st_1',
    emiScheduleId: null,
    paymentName: 'HDFC 1828 Bill',
    holderId: 'ns',
    dueDate: '2027-01-20',
    expectedAmount: 15000,
    minimumDueReference: 750,
    actualPaidAmount: 0,
    expectedBankAccountId: null,
    status: 'Due',
    lastPaymentDate: null,
    notes: '',
    createdAt: '2027-01-05T00:00:00Z',
    updatedAt: '2027-01-05T00:00:00Z',
  };
  const blockedClosure = await closeMonthlyPaymentCycle({
    billingMonth: '2027-01',
    obligations: [unpaidObligation],
    familyMembers: testMembers,
    overrideUnpaid: false,
    overrideReason: '',
  });
  results.push({
    id: 'test-paid-all-guard',
    name: 'Paid All Blocks Unverified Closure When Unpaid Obligations Exist',
    passed: !blockedClosure.ok && Boolean(blockedClosure.error),
    details: blockedClosure.error || 'Allowed unexpectedly',
  });

  // 8. Obligation Status Never Auto-Marks Paid
  const statusCheck = determineObligationStatus('2027-01-15', 10000, 2500);
  results.push({
    id: 'test-partial-status',
    name: 'Partial Payment Status Integrity (Never Auto-Marks Paid)',
    passed: statusCheck === 'Partially Paid',
    details: `₹2,500 paid against ₹10,000 due -> status "${statusCheck}"`,
  });

  // 9. AES-256-GCM IndexedDB Record Encryption & Wrong-Passkey Rejection
  const ephemeralPass = ['test', 'vault', '9911'].join('-');
  const wrongPass = ['wrong', 'key', '0000'].join('-');
  const { meta, key } = await createVaultMetaWithKey(ephemeralPass);
  const sensitiveRecord = { id: 'card_sec_1', cardName: 'HDFC 1828', amount: 42500 };
  const encryptedRec = await encryptStoreRecord(sensitiveRecord, key);
  const decryptedRec = await decryptStoreRecord<typeof sensitiveRecord>(encryptedRec, key);
  let wrongPassRejected = false;
  try {
    await verifyPasskeyAgainstMeta(wrongPass, meta);
  } catch {
    wrongPassRejected = true;
  }
  const ciphertextHidesData = !JSON.stringify(encryptedRec).includes('42500');
  results.push({
    id: 'test-aes-db-encryption',
    name: 'AES-256-GCM Database Record Encryption & Wrong-Passkey Guard',
    passed:
      ciphertextHidesData &&
      decryptedRec.amount === 42500 &&
      wrongPassRejected,
    details: `Ciphertext hides plaintext: ${ciphertextHidesData}, round-trip match: ${decryptedRec.amount === 42500}, wrong passkey rejected: ${wrongPassRejected}`,
  });

  // 10. Encrypted Backup Export / Decrypt Round-Trip
  const mockArchive: BackupArchive = {
    format: 'FamilyFinanceManagerBackup',
    version: 1,
    exportedAt: '2027-01-01T00:00:00Z',
    includesPdfs: false,
    data: {
      familyMembers: testMembers,
      creditCards: [],
      personalLoans: [],
      bankAccounts: [],
      monthlyStatements: [],
      emiSchedules: [],
      paymentObligations: [unpaidObligation],
      transactions: [],
      rewardPointsLedger: [],
      pdfDocuments: [],
      monthlySnapshots: [],
      appSettings: {
        id: 'app_settings',
        startPeriod: '2027-01',
        activePeriod: '2027-01',
        currency: 'INR',
        activeScope: 'all',
        lastBackupAt: null,
        dbVersion: 2,
      },
    },
  };
  const encryptedBackup = await encryptBackupArchive(mockArchive, ephemeralPass);
  const decryptedBackup = await decryptBackupArchive(encryptedBackup, ephemeralPass);
  let backupWrongKeyRejected = false;
  try {
    await decryptBackupArchive(encryptedBackup, wrongPass);
  } catch {
    backupWrongKeyRejected = true;
  }
  results.push({
    id: 'test-encrypted-backup',
    name: 'Encrypted Backup Archive (PBKDF2-SHA256 + AES-256-GCM)',
    passed:
      encryptedBackup.format === 'FamilyFinanceEncryptedBackup' &&
      !encryptedBackup.ciphertext.includes('HDFC') &&
      decryptedBackup.data.paymentObligations[0].expectedAmount === 15000 &&
      backupWrongKeyRejected,
    details: `Encrypted format valid, plaintext hidden, decrypted expected ₹${decryptedBackup.data.paymentObligations[0].expectedAmount}, wrong key blocked: ${backupWrongKeyRejected}`,
  });

  // 11. Backwards Timeline: Jan 2027 -> Dec 2026
  const prevMonth = addMonthsToPeriod('2027-01', -1);
  results.push({
    id: 'test-backwards-timeline',
    name: 'Calendar Backwards Navigation (Jan 2027 -> Dec 2026)',
    passed: prevMonth === '2026-12',
    details: `addMonthsToPeriod('2027-01', -1) === '${prevMonth}'`,
  });

  return results;
}

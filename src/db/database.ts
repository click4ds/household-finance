import {
  AppSettings,
  BankAccount,
  CreditCard,
  EmiScheduleItem,
  FamilyMember,
  FamilyMemberId,
  MonthlySnapshot,
  MonthlyStatement,
  PaymentObligation,
  PaymentStatus,
  PdfDocumentRecord,
  PersonalLoan,
  RewardPointsEntry,
  TransactionRecord,
} from '../types/finance';
import {
  APP_START_PERIOD,
  generateLoanEmiSchedule,
  isValidIsoDate,
  round2,
} from '../utils/calculations';
import {
  createVaultMetaWithKey,
  decryptBackupArchive,
  decryptStoreRecord,
  encryptBackupArchive,
  EncryptedBackupArchive,
  encryptStoreRecord,
  isEncryptedStoreRecord,
  validatePasskeyFormat,
  VaultMetaRecord,
  verifyPasskeyAgainstMeta,
} from './cryptoVault';

const DB_NAME = 'FamilyFinanceManagerDB';
const DB_VERSION = 2;

export const STORE_NAMES = {
  FAMILY_MEMBERS: 'familyMembers',
  CREDIT_CARDS: 'creditCards',
  PERSONAL_LOANS: 'personalLoans',
  BANK_ACCOUNTS: 'bankAccounts',
  MONTHLY_STATEMENTS: 'monthlyStatements',
  EMI_SCHEDULES: 'emiSchedules',
  PAYMENT_OBLIGATIONS: 'paymentObligations',
  TRANSACTIONS: 'transactions',
  REWARD_POINTS: 'rewardPointsLedger',
  PDF_DOCUMENTS: 'pdfDocuments',
  MONTHLY_SNAPSHOTS: 'monthlySnapshots',
  APP_SETTINGS: 'appSettings',
  VAULT_META: 'vaultMeta',
} as const;

export const DATA_STORE_NAMES = [
  STORE_NAMES.FAMILY_MEMBERS,
  STORE_NAMES.CREDIT_CARDS,
  STORE_NAMES.PERSONAL_LOANS,
  STORE_NAMES.BANK_ACCOUNTS,
  STORE_NAMES.MONTHLY_STATEMENTS,
  STORE_NAMES.EMI_SCHEDULES,
  STORE_NAMES.PAYMENT_OBLIGATIONS,
  STORE_NAMES.TRANSACTIONS,
  STORE_NAMES.REWARD_POINTS,
  STORE_NAMES.PDF_DOCUMENTS,
  STORE_NAMES.MONTHLY_SNAPSHOTS,
  STORE_NAMES.APP_SETTINGS,
] as const;

export const INITIAL_FAMILY_MEMBERS: FamilyMember[] = [
  {
    id: 'kk',
    name: 'Kanwaljit Kaur',
    shortCode: 'KK',
    roleLabel: 'Family Member',
    accentColor: '#7C3AED',
  },
  {
    id: 'ds',
    name: 'Dharminder Singh',
    shortCode: 'DS',
    roleLabel: 'Family Member',
    accentColor: '#F95B1A',
  },
  {
    id: 'ns',
    name: 'Nirmal Singh',
    shortCode: 'NS',
    roleLabel: 'Family Member',
    accentColor: '#0F766E',
  },
];

function createSeedCard(
  id: string,
  cardName: string,
  bankName: string,
  holderId: FamilyMemberId | null,
  lastFour: string,
  colorHex: string
): CreditCard {
  const now = new Date().toISOString();
  return {
    id,
    cardName,
    bankName,
    holderId,
    lastFour,
    colorHex,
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
  };
}

export function getInitialCreditCards(): CreditCard[] {
  return [
    // Nirmal Singh (NS)
    createSeedCard('cc_ns_hdfc_1828', 'HDFC 1828', 'HDFC Bank', 'ns', '1828', '#18181B'),
    createSeedCard('cc_ns_idfc_8652', 'IDFC 8652', 'IDFC FIRST Bank', 'ns', '8652', '#991B1B'),
    createSeedCard('cc_ns_idfc_7782', 'IDFC 7782', 'IDFC FIRST Bank', 'ns', '7782', '#B91C1C'),

    // Dharminder Singh (DS)
    createSeedCard('cc_ds_idfc_2945', 'IDFC 2945', 'IDFC FIRST Bank', 'ds', '2945', '#DC2626'),
    createSeedCard('cc_ds_hdfc_neu_2891', 'HDFC NEU 2891', 'HDFC Bank', 'ds', '2891', '#6D28D9'),
    createSeedCard('cc_ds_federal_0607', 'FEDERAL 0607', 'Federal Bank', 'ds', '0607', '#0F766E'),
    createSeedCard('cc_ds_axis_8333', 'AXIS 8333', 'Axis Bank', 'ds', '8333', '#9D174D'),
    createSeedCard('cc_ds_axis_ace', 'AXIS ACE', 'Axis Bank', 'ds', '', '#BE185D'),

    // Unassigned cards — ownership to be assigned later by user
    createSeedCard('cc_un_sbi', 'SBI', 'State Bank of India', null, '', '#3F3F46'),
    createSeedCard('cc_un_kotak', 'KOTAK', 'Kotak Mahindra Bank', null, '', '#E11D48'),
    createSeedCard('cc_un_bob', 'BOB', 'Bank of Baroda', null, '', '#EA580C'),
    createSeedCard('cc_un_yes_nx_wave', 'YES BANK NX WAVE', 'Yes Bank', null, '', '#F95B1A'),
    createSeedCard('cc_un_pnb', 'PNB', 'Punjab National Bank', null, '', '#A16207'),
    createSeedCard('cc_un_gk_one', 'GK ONE CARD', 'OneCard', null, '', '#27272A'),
    createSeedCard('cc_un_hdfc_tata_neu', 'HDFC TATA NEU', 'HDFC Bank', null, '', '#7C3AED'),
    createSeedCard('cc_un_jm_csb_edge', 'JM CSB EDGE', 'CSB Bank', null, '', '#0D9488'),
    createSeedCard('cc_un_sbi_card', 'SBI CARD', 'SBI Card', null, '', '#52525B'),
  ];
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'app_settings',
  startPeriod: APP_START_PERIOD,
  activePeriod: APP_START_PERIOD,
  currency: 'INR',
  activeScope: 'all',
  lastBackupAt: null,
  dbVersion: DB_VERSION,
};

let dbPromise: Promise<IDBDatabase> | null = null;
let activeVaultKey: CryptoKey | null = null;
let activeVaultPasskey: string | null = null;

export function isVaultUnlocked(): boolean {
  return activeVaultKey !== null;
}

export function lockVault(): void {
  activeVaultKey = null;
  activeVaultPasskey = null;
  processedSubmissionTokens.clear();
}

function requireVaultKey(): CryptoKey {
  if (!activeVaultKey) {
    throw new Error('Vault is locked. Please unlock with your passkey.');
  }
  return activeVaultKey;
}

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const upgradeTx = (event.target as IDBOpenDBRequest).transaction;

      const stores = Object.values(STORE_NAMES);
      for (const storeName of stores) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        } else if (upgradeTx && storeName !== STORE_NAMES.VAULT_META) {
          // Drop legacy plaintext secondary indexes so encrypted records never expose metadata
          const store = upgradeTx.objectStore(storeName);
          for (const idxName of Array.from(store.indexNames)) {
            store.deleteIndex(idxName);
          }
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Failed to open IndexedDB database'));
    };
  });

  return dbPromise;
}

function getRawAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

function putRawInStore<T>(db: IDBDatabase, storeName: string, record: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function putManyRawInStore<T>(db: IDBDatabase, storeName: string, records: T[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const rec of records) {
      store.put(rec);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllFromStore<T extends { id: string }>(
  db: IDBDatabase,
  storeName: string
): Promise<T[]> {
  const key = requireVaultKey();
  const rawList = await getRawAllFromStore<unknown>(db, storeName);
  return Promise.all(rawList.map((raw) => decryptStoreRecord<T>(raw, key)));
}

async function putInStore<T extends { id: string }>(
  db: IDBDatabase,
  storeName: string,
  record: T
): Promise<void> {
  const key = requireVaultKey();
  const encrypted = await encryptStoreRecord(record, key);
  await putRawInStore(db, storeName, encrypted);
}

async function putManyInStore<T extends { id: string }>(
  db: IDBDatabase,
  storeName: string,
  records: T[]
): Promise<void> {
  if (records.length === 0) return;
  const key = requireVaultKey();
  const encryptedList = await Promise.all(
    records.map((rec) => encryptStoreRecord(rec, key))
  );
  await putManyRawInStore(db, storeName, encryptedList);
}

function deleteFromStore(db: IDBDatabase, storeName: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function clearStore(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function getVaultBootstrapState(): Promise<{
  configured: boolean;
  meta: VaultMetaRecord | null;
  hasLegacyPlaintextData: boolean;
}> {
  const db = await openDatabase();
  const metas = await getRawAllFromStore<VaultMetaRecord>(db, STORE_NAMES.VAULT_META);
  const meta = metas.find((m) => m.id === 'vault_meta') || null;
  if (meta) {
    return { configured: true, meta, hasLegacyPlaintextData: false };
  }
  const existingCards = await getRawAllFromStore<unknown>(db, STORE_NAMES.CREDIT_CARDS);
  const hasLegacyPlaintextData =
    existingCards.length > 0 && !isEncryptedStoreRecord(existingCards[0]);
  return { configured: false, meta: null, hasLegacyPlaintextData };
}

export async function setupVaultPasskey(passkey: string): Promise<void> {
  const check = validatePasskeyFormat(passkey);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid passkey format.');
  }
  const db = await openDatabase();
  const existingMetas = await getRawAllFromStore<VaultMetaRecord>(
    db,
    STORE_NAMES.VAULT_META
  );
  if (existingMetas.some((m) => m.id === 'vault_meta')) {
    throw new Error('Vault passkey is already configured.');
  }

  const { meta, key } = await createVaultMetaWithKey(check.normalized);
  await putRawInStore(db, STORE_NAMES.VAULT_META, meta);

  // Encrypt any pre-existing unencrypted IndexedDB records in place
  for (const storeName of DATA_STORE_NAMES) {
    const rawItems = await getRawAllFromStore<Record<string, unknown>>(db, storeName);
    const plaintextItems = rawItems.filter(
      (item) => item && typeof item.id === 'string' && !isEncryptedStoreRecord(item)
    ) as Array<{ id: string }>;
    if (plaintextItems.length > 0) {
      const encrypted = await Promise.all(
        plaintextItems.map((rec) => encryptStoreRecord(rec, key))
      );
      await putManyRawInStore(db, storeName, encrypted);
    }
  }

  activeVaultKey = key;
  activeVaultPasskey = check.normalized;
}

export async function unlockVaultWithPasskey(
  passkey: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const db = await openDatabase();
    const metas = await getRawAllFromStore<VaultMetaRecord>(
      db,
      STORE_NAMES.VAULT_META
    );
    const meta = metas.find((m) => m.id === 'vault_meta');
    if (!meta) {
      return { ok: false, error: 'Vault has not been initialized yet.' };
    }
    const key = await verifyPasskeyAgainstMeta(passkey, meta);
    activeVaultKey = key;
    activeVaultPasskey = passkey.trim();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Incorrect passkey.',
    };
  }
}

export async function changeVaultPasskey(
  currentPasskey: string,
  newPasskey: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const newCheck = validatePasskeyFormat(newPasskey);
    if (!newCheck.valid) {
      return { ok: false, error: newCheck.error };
    }
    const db = await openDatabase();
    const metas = await getRawAllFromStore<VaultMetaRecord>(
      db,
      STORE_NAMES.VAULT_META
    );
    const meta = metas.find((m) => m.id === 'vault_meta');
    if (!meta) {
      return { ok: false, error: 'Vault is not configured.' };
    }

    const oldKey = await verifyPasskeyAgainstMeta(currentPasskey, meta);
    const decryptedStores = new Map<string, Array<{ id: string }>>();

    for (const storeName of DATA_STORE_NAMES) {
      const rawList = await getRawAllFromStore<unknown>(db, storeName);
      const decrypted = await Promise.all(
        rawList.map((raw) => decryptStoreRecord<{ id: string }>(raw, oldKey))
      );
      decryptedStores.set(storeName, decrypted);
    }

    const { meta: nextMeta, key: nextKey } = await createVaultMetaWithKey(
      newCheck.normalized
    );

    for (const storeName of DATA_STORE_NAMES) {
      const items = decryptedStores.get(storeName) || [];
      if (items.length > 0) {
        const encrypted = await Promise.all(
          items.map((item) => encryptStoreRecord(item, nextKey))
        );
        await putManyRawInStore(db, storeName, encrypted);
      }
    }

    await putRawInStore(db, STORE_NAMES.VAULT_META, nextMeta);
    activeVaultKey = nextKey;
    activeVaultPasskey = newCheck.normalized;
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Failed to update vault passkey.',
    };
  }
}

export interface FullFinanceDataset {
  familyMembers: FamilyMember[];
  creditCards: CreditCard[];
  personalLoans: PersonalLoan[];
  bankAccounts: BankAccount[];
  monthlyStatements: MonthlyStatement[];
  emiSchedules: EmiScheduleItem[];
  paymentObligations: PaymentObligation[];
  transactions: TransactionRecord[];
  rewardPointsLedger: RewardPointsEntry[];
  pdfDocuments: PdfDocumentRecord[];
  monthlySnapshots: MonthlySnapshot[];
  appSettings: AppSettings;
}

export async function initializeAndLoadAll(): Promise<FullFinanceDataset> {
  const db = await openDatabase();

  let familyMembers = await getAllFromStore<FamilyMember>(db, STORE_NAMES.FAMILY_MEMBERS);
  if (familyMembers.length === 0) {
    await putManyInStore(db, STORE_NAMES.FAMILY_MEMBERS, INITIAL_FAMILY_MEMBERS);
    familyMembers = INITIAL_FAMILY_MEMBERS;
  }

  let creditCards = await getAllFromStore<CreditCard>(db, STORE_NAMES.CREDIT_CARDS);
  if (creditCards.length === 0) {
    const initialCards = getInitialCreditCards();
    await putManyInStore(db, STORE_NAMES.CREDIT_CARDS, initialCards);
    creditCards = initialCards;
  }

  const settingsArr = await getAllFromStore<AppSettings>(db, STORE_NAMES.APP_SETTINGS);
  let appSettings = settingsArr[0];
  if (!appSettings) {
    await putInStore(db, STORE_NAMES.APP_SETTINGS, DEFAULT_APP_SETTINGS);
    appSettings = DEFAULT_APP_SETTINGS;
  }

  const [
    personalLoans,
    bankAccounts,
    monthlyStatements,
    emiSchedules,
    paymentObligations,
    transactions,
    rewardPointsLedger,
    pdfDocuments,
    monthlySnapshots,
  ] = await Promise.all([
    getAllFromStore<PersonalLoan>(db, STORE_NAMES.PERSONAL_LOANS),
    getAllFromStore<BankAccount>(db, STORE_NAMES.BANK_ACCOUNTS),
    getAllFromStore<MonthlyStatement>(db, STORE_NAMES.MONTHLY_STATEMENTS),
    getAllFromStore<EmiScheduleItem>(db, STORE_NAMES.EMI_SCHEDULES),
    getAllFromStore<PaymentObligation>(db, STORE_NAMES.PAYMENT_OBLIGATIONS),
    getAllFromStore<TransactionRecord>(db, STORE_NAMES.TRANSACTIONS),
    getAllFromStore<RewardPointsEntry>(db, STORE_NAMES.REWARD_POINTS),
    getAllFromStore<PdfDocumentRecord>(db, STORE_NAMES.PDF_DOCUMENTS),
    getAllFromStore<MonthlySnapshot>(db, STORE_NAMES.MONTHLY_SNAPSHOTS),
  ]);

  return {
    familyMembers,
    creditCards,
    personalLoans,
    bankAccounts,
    monthlyStatements,
    emiSchedules,
    paymentObligations,
    transactions,
    rewardPointsLedger,
    pdfDocuments,
    monthlySnapshots,
    appSettings,
  };
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  const db = await openDatabase();
  await putInStore(db, STORE_NAMES.APP_SETTINGS, settings);
}

export async function saveCreditCard(card: CreditCard): Promise<void> {
  const db = await openDatabase();
  await putInStore(db, STORE_NAMES.CREDIT_CARDS, {
    ...card,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteCreditCard(cardId: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORE_NAMES.CREDIT_CARDS, cardId);
}

export async function saveBankAccount(account: BankAccount): Promise<void> {
  const db = await openDatabase();
  await putInStore(db, STORE_NAMES.BANK_ACCOUNTS, {
    ...account,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteBankAccount(accountId: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, STORE_NAMES.BANK_ACCOUNTS, accountId);
}

export async function savePdfDocument(doc: PdfDocumentRecord): Promise<void> {
  const db = await openDatabase();
  await putInStore(db, STORE_NAMES.PDF_DOCUMENTS, doc);
}

/**
 * Registers or updates a Monthly Credit Card Statement and automatically creates
 * the corresponding Monthly Payment Obligation + Reward Points snapshot.
 * Prevents duplicate statements for the same (cardId, statementPeriodKey).
 */
export async function saveCreditCardStatementAndObligation(
  statement: MonthlyStatement,
  card: CreditCard,
  rewardSourceLabel: string
): Promise<{ ok: boolean; error?: string }> {
  const db = await openDatabase();
  const existing = await getAllFromStore<MonthlyStatement>(db, STORE_NAMES.MONTHLY_STATEMENTS);
  const duplicate = existing.find(
    (s) =>
      s.cardId === statement.cardId &&
      s.statementPeriodKey === statement.statementPeriodKey &&
      s.id !== statement.id
  );

  if (duplicate) {
    return {
      ok: false,
      error: `A verified statement for ${card.cardName} in ${statement.statementPeriodKey} already exists. Duplicate monthly bills are blocked.`,
    };
  }

  await putInStore(db, STORE_NAMES.MONTHLY_STATEMENTS, statement);

  // Create or update payment obligation (default expected amount is FULL statement amount, never minimum due)
  const existingObligations = await getAllFromStore<PaymentObligation>(
    db,
    STORE_NAMES.PAYMENT_OBLIGATIONS
  );
  const existingOb = existingObligations.find(
    (ob) => ob.statementId === statement.id
  );

  const now = new Date().toISOString();
  const status = determineObligationStatus(
    statement.dueDate,
    statement.totalStatementAmount,
    existingOb?.actualPaidAmount ?? 0,
    existingOb?.status
  );

  // Payment obligation month follows the Payment Due Date month (e.g., Dec 2026 bill due Jan 2027 -> 2027-01)
  const obligationBillingMonth = isValidIsoDate(statement.dueDate)
    ? statement.dueDate.slice(0, 7)
    : statement.statementPeriodKey;

  const obligation: PaymentObligation = {
    id: existingOb?.id ?? `ob_cc_${statement.cardId}_${statement.statementPeriodKey}`,
    billingMonth: obligationBillingMonth,
    instrumentType: 'credit_card',
    instrumentId: statement.cardId,
    statementId: statement.id,
    emiScheduleId: null,
    paymentName: `${card.cardName}${card.lastFour ? ` (••${card.lastFour})` : ''} Bill`,
    holderId: card.holderId,
    dueDate: statement.dueDate,
    expectedAmount: round2(statement.totalStatementAmount),
    minimumDueReference:
      statement.minimumAmountDue !== null ? round2(statement.minimumAmountDue) : null,
    actualPaidAmount: existingOb?.actualPaidAmount ?? 0,
    expectedBankAccountId:
      statement.expectedBankAccountId ?? card.defaultPaymentBankId ?? null,
    status,
    lastPaymentDate: existingOb?.lastPaymentDate ?? null,
    notes: existingOb?.notes ?? `Statement ${statement.statementPeriodLabel}`,
    createdAt: existingOb?.createdAt ?? now,
    updatedAt: now,
  };

  await putInStore(db, STORE_NAMES.PAYMENT_OBLIGATIONS, obligation);

  // Update card summary fields from confirmed statement
  const updatedCard: CreditCard = {
    ...card,
    currentOutstanding:
      statement.totalOutstandingAmount ?? statement.totalStatementAmount,
    rewardPointsBalance:
      statement.availableRewardPoints ?? card.rewardPointsBalance,
    rewardExpiryDate: statement.rewardExpiryDisclosed
      ? statement.rewardExpiryDate
      : card.rewardExpiryDate,
    rewardExpiryDisclosed:
      statement.rewardExpiryDisclosed || card.rewardExpiryDisclosed,
    updatedAt: now,
  };
  await putInStore(db, STORE_NAMES.CREDIT_CARDS, updatedCard);

  // Save Reward Points ledger snapshot if any reward field was supplied
  if (
    statement.availableRewardPoints !== null ||
    statement.rewardPointsEarned !== null ||
    statement.redeemedPoints !== null ||
    statement.expiringPoints !== null
  ) {
    const rewardEntry: RewardPointsEntry = {
      id: `rp_${statement.id}`,
      cardId: card.id,
      holderId: card.holderId,
      statementId: statement.id,
      asOfDate: statement.statementDate,
      availablePoints: statement.availableRewardPoints,
      earnedPoints: statement.rewardPointsEarned,
      redeemedPoints: statement.redeemedPoints,
      expiringPoints: statement.expiringPoints,
      expirationDate: statement.rewardExpiryDisclosed ? statement.rewardExpiryDate : null,
      expiryDisclosed: statement.rewardExpiryDisclosed,
      sourceLabel: rewardSourceLabel,
      createdAt: now,
    };
    await putInStore(db, STORE_NAMES.REWARD_POINTS, rewardEntry);
  }

  return { ok: true };
}

/**
 * Registers a Personal Loan and deterministically generates its EMI schedule
 * and monthly payment obligations from January 2027 onward without duplicates.
 */
export async function savePersonalLoanAndSchedule(
  loan: PersonalLoan,
  customSchedule?: EmiScheduleItem[]
): Promise<void> {
  const db = await openDatabase();
  const now = new Date().toISOString();

  await putInStore(db, STORE_NAMES.PERSONAL_LOANS, {
    ...loan,
    updatedAt: now,
  });

  // Preserve existing paid EMI statuses if updating an existing loan
  const existingEmis = (
    await getAllFromStore<EmiScheduleItem>(db, STORE_NAMES.EMI_SCHEDULES)
  ).filter((e) => e.loanId === loan.id);

  const generated =
    customSchedule && customSchedule.length > 0
      ? customSchedule
      : generateLoanEmiSchedule(loan);

  const mergedEmis: EmiScheduleItem[] = generated.map((item) => {
    const prev = existingEmis.find(
      (e) => e.installmentNumber === item.installmentNumber
    );
    if (prev && (prev.status === 'Paid' || prev.status === 'Partially Paid')) {
      return {
        ...item,
        status: prev.status,
        paidAmount: prev.paidAmount,
        paidDate: prev.paidDate,
        sourceBankAccountId: prev.sourceBankAccountId,
        transactionId: prev.transactionId,
      };
    }
    return item;
  });

  await putManyInStore(db, STORE_NAMES.EMI_SCHEDULES, mergedEmis);

  // Sync PaymentObligations for all unpaid/active EMIs (including pre-2027 if unpaid)
  const existingObs = await getAllFromStore<PaymentObligation>(
    db,
    STORE_NAMES.PAYMENT_OBLIGATIONS
  );

  const obligationsToPut: PaymentObligation[] = [];
  for (const emi of mergedEmis) {
    if (
      emi.status === 'Paid' &&
      emi.installmentNumber <= (loan.emisAlreadyPaidBeforeApp || 0)
    ) {
      // Pre-app EMIs already marked paid before tracking do not clutter obligations
      continue;
    }
    const existingOb = existingObs.find((ob) => ob.emiScheduleId === emi.id);
    const status = determineObligationStatus(
      emi.dueDate,
      emi.emiAmount,
      existingOb?.actualPaidAmount ?? emi.paidAmount,
      emi.status
    );

    obligationsToPut.push({
      id: existingOb?.id ?? `ob_loan_${emi.id}`,
      billingMonth: emi.billingMonth,
      instrumentType: 'personal_loan',
      instrumentId: loan.id,
      statementId: null,
      emiScheduleId: emi.id,
      paymentName: `${loan.loanName} · EMI #${emi.installmentNumber}/${loan.totalEmis}`,
      holderId: loan.borrowerId,
      dueDate: emi.dueDate,
      expectedAmount: round2(emi.emiAmount),
      minimumDueReference: null,
      actualPaidAmount: existingOb?.actualPaidAmount ?? emi.paidAmount,
      expectedBankAccountId:
        existingOb?.expectedBankAccountId ?? loan.linkedBankAccountId ?? null,
      status,
      lastPaymentDate: existingOb?.lastPaymentDate ?? emi.paidDate,
      notes: existingOb?.notes ?? `Lender: ${loan.lenderName}`,
      createdAt: existingOb?.createdAt ?? now,
      updatedAt: now,
    });
  }

  if (obligationsToPut.length > 0) {
    await putManyInStore(db, STORE_NAMES.PAYMENT_OBLIGATIONS, obligationsToPut);
  }
}

export function determineObligationStatus(
  dueDate: string,
  expectedAmount: number,
  actualPaidAmount: number,
  explicitStatus?: PaymentStatus
): PaymentStatus {
  if (explicitStatus === 'Cancelled') return 'Cancelled';
  if (actualPaidAmount >= expectedAmount && expectedAmount > 0) return 'Paid';
  if (actualPaidAmount > 0 && actualPaidAmount < expectedAmount) return 'Partially Paid';

  const today = new Date().toISOString().slice(0, 10);
  if (dueDate < today) return 'Overdue';
  if (dueDate === today) return 'Due';
  return 'Upcoming';
}

export interface ConfirmPaymentPayload {
  obligationId: string;
  amount: number;
  paymentDate: string;
  sourceBankAccountId: string | null;
  sourceBankAccountLabel: string;
  notes: string;
  isCustomAmount?: boolean;
  submissionToken: string;
}

const processedSubmissionTokens = new Set<string>();

/**
 * Confirms an individual payment obligation:
 * 1. Prevents duplicate transaction creation via submission token + exact duplicate check
 * 2. Updates PaymentObligation status & actualPaidAmount
 * 3. Creates immutable TransactionRecord
 * 4. Updates linked EmiScheduleItem or CreditCard outstanding balance
 */
export async function confirmPaymentObligation(
  payload: ConfirmPaymentPayload
): Promise<{ ok: boolean; transaction?: TransactionRecord; error?: string }> {
  if (processedSubmissionTokens.has(payload.submissionToken)) {
    return {
      ok: false,
      error: 'Duplicate payment submission prevented. This payment was already recorded.',
    };
  }
  if (!payload.amount || payload.amount <= 0) {
    return { ok: false, error: 'Payment amount must be greater than ₹0.' };
  }

  const db = await openDatabase();
  const obligations = await getAllFromStore<PaymentObligation>(
    db,
    STORE_NAMES.PAYMENT_OBLIGATIONS
  );
  const obligation = obligations.find((o) => o.id === payload.obligationId);
  if (!obligation) {
    return { ok: false, error: 'Payment obligation not found.' };
  }
  if (obligation.status === 'Paid') {
    return {
      ok: false,
      error: 'This obligation is already fully Paid. Duplicate payment blocked.',
    };
  }

  processedSubmissionTokens.add(payload.submissionToken);

  const allTransactions = await getAllFromStore<TransactionRecord>(
    db,
    STORE_NAMES.TRANSACTIONS
  );

  // Guard against rapid double-click creating identical transaction within same second
  const duplicateRecent = allTransactions.find(
    (t) =>
      t.obligationId === obligation.id &&
      t.transactionDate === payload.paymentDate &&
      Math.abs(t.amount - round2(payload.amount)) < 0.01 &&
      Date.now() - new Date(t.createdAt).getTime() < 5000
  );
  if (duplicateRecent) {
    return {
      ok: false,
      error: 'Duplicate transaction detected for this obligation.',
    };
  }

  const monthDigits = obligation.billingMonth.replace('-', '');
  let seqNum = allTransactions.length + 1;
  let txnId = `TXN-${monthDigits}-${String(seqNum).padStart(4, '0')}`;
  while (allTransactions.some((t) => t.id === txnId)) {
    seqNum += 1;
    txnId = `TXN-${monthDigits}-${String(seqNum).padStart(4, '0')}`;
  }
  const now = new Date().toISOString();

  const transactionType: TransactionRecord['transactionType'] =
    obligation.instrumentType === 'personal_loan'
      ? 'Personal Loan EMI'
      : payload.isCustomAmount
      ? 'Custom Card Payment'
      : 'Credit Card Bill Payment';

  const newTxn: TransactionRecord = {
    id: txnId,
    transactionDate: payload.paymentDate,
    billingMonth: obligation.billingMonth,
    instrumentType: obligation.instrumentType,
    instrumentId: obligation.instrumentId,
    instrumentName: obligation.paymentName,
    holderId: obligation.holderId,
    transactionType,
    amount: round2(payload.amount),
    sourceBankAccountId: payload.sourceBankAccountId,
    sourceBankAccountLabel: payload.sourceBankAccountLabel || 'Unspecified Bank Account',
    obligationId: obligation.id,
    statementId: obligation.statementId,
    loanId: obligation.instrumentType === 'personal_loan' ? obligation.instrumentId : null,
    emiScheduleId: obligation.emiScheduleId,
    notes: payload.notes.trim(),
    createdAt: now,
  };

  await putInStore(db, STORE_NAMES.TRANSACTIONS, newTxn);

  const newPaidTotal = round2(obligation.actualPaidAmount + payload.amount);
  const newStatus: PaymentStatus =
    newPaidTotal >= obligation.expectedAmount ? 'Paid' : 'Partially Paid';

  const updatedObligation: PaymentObligation = {
    ...obligation,
    actualPaidAmount: newPaidTotal,
    status: newStatus,
    lastPaymentDate: payload.paymentDate,
    expectedBankAccountId:
      payload.sourceBankAccountId ?? obligation.expectedBankAccountId,
    notes: payload.notes ? payload.notes.trim() : obligation.notes,
    updatedAt: now,
  };
  await putInStore(db, STORE_NAMES.PAYMENT_OBLIGATIONS, updatedObligation);

  // Sync EMI schedule item if Personal Loan
  if (obligation.emiScheduleId) {
    const emis = await getAllFromStore<EmiScheduleItem>(db, STORE_NAMES.EMI_SCHEDULES);
    const emi = emis.find((e) => e.id === obligation.emiScheduleId);
    if (emi) {
      await putInStore(db, STORE_NAMES.EMI_SCHEDULES, {
        ...emi,
        status: newStatus,
        paidAmount: newPaidTotal,
        paidDate: payload.paymentDate,
        sourceBankAccountId: payload.sourceBankAccountId,
        transactionId: txnId,
      });
    }
  }

  // Sync Credit Card outstanding balance if Credit Card
  if (obligation.instrumentType === 'credit_card') {
    const cards = await getAllFromStore<CreditCard>(db, STORE_NAMES.CREDIT_CARDS);
    const card = cards.find((c) => c.id === obligation.instrumentId);
    if (card && card.currentOutstanding !== null) {
      const reduced = Math.max(0, round2(card.currentOutstanding - payload.amount));
      await putInStore(db, STORE_NAMES.CREDIT_CARDS, {
        ...card,
        currentOutstanding: reduced,
        updatedAt: now,
      });
    }
  }

  return { ok: true, transaction: newTxn };
}

/**
 * Manual Paid All / Monthly Cycle Verification & Snapshot Closure.
 * Never automatically marks unpaid obligations as paid.
 * Requires override flag + reason if any obligations remain unpaid.
 */
export async function closeMonthlyPaymentCycle(params: {
  billingMonth: string;
  obligations: PaymentObligation[];
  familyMembers: FamilyMember[];
  overrideUnpaid: boolean;
  overrideReason: string;
}): Promise<{ ok: boolean; snapshot?: MonthlySnapshot; error?: string }> {
  const { billingMonth, obligations, familyMembers, overrideUnpaid, overrideReason } =
    params;

  const activeObs = obligations.filter((o) => o.status !== 'Cancelled');
  const pendingOrOverdue = activeObs.filter((o) => o.status !== 'Paid');

  if (pendingOrOverdue.length > 0 && !overrideUnpaid) {
    return {
      ok: false,
      error: `${pendingOrOverdue.length} obligation(s) are still unpaid or partially paid. Mark them paid individually or provide an explicit manual override reason to close the month.`,
    };
  }
  if (pendingOrOverdue.length > 0 && overrideUnpaid && !overrideReason.trim()) {
    return {
      ok: false,
      error: 'Please enter a brief explanation for closing the month with unpaid obligations.',
    };
  }

  const totalExpected = round2(activeObs.reduce((s, o) => s + o.expectedAmount, 0));
  const totalActualPaid = round2(
    activeObs.reduce((s, o) => s + o.actualPaidAmount, 0)
  );
  const totalOutstanding = round2(Math.max(0, totalExpected - totalActualPaid));
  const completedCount = activeObs.filter((o) => o.status === 'Paid').length;
  const pendingCount = pendingOrOverdue.length;

  const memberGroups: Array<FamilyMemberId | 'unassigned'> = [
    'kk',
    'ds',
    'ns',
    'unassigned',
  ];

  const memberBreakdown = memberGroups.map((group) => {
    const matching = activeObs.filter((o) =>
      group === 'unassigned' ? o.holderId === null : o.holderId === group
    );
    const memberObj = familyMembers.find((m) => m.id === group);
    const expected = round2(matching.reduce((s, o) => s + o.expectedAmount, 0));
    const paid = round2(matching.reduce((s, o) => s + o.actualPaidAmount, 0));
    return {
      holderId: group,
      memberName: memberObj ? memberObj.name : 'Unassigned Cards',
      expected,
      paid,
      outstanding: round2(Math.max(0, expected - paid)),
    };
  });

  const snapshot: MonthlySnapshot = {
    id: billingMonth,
    billingMonth,
    closedAt: new Date().toISOString(),
    totalExpected,
    totalActualPaid,
    totalOutstanding,
    completedCount,
    pendingCount,
    overrideUsed: pendingCount > 0 && overrideUnpaid,
    overrideReason: overrideReason.trim(),
    memberBreakdown,
    obligationSnapshots: activeObs.map((o) => ({
      obligationId: o.id,
      paymentName: o.paymentName,
      instrumentType: o.instrumentType,
      holderId: o.holderId,
      dueDate: o.dueDate,
      expectedAmount: o.expectedAmount,
      actualPaidAmount: o.actualPaidAmount,
      status: o.status,
    })),
  };

  const db = await openDatabase();
  await putInStore(db, STORE_NAMES.MONTHLY_SNAPSHOTS, snapshot);
  return { ok: true, snapshot };
}

export interface BackupArchive {
  format: 'FamilyFinanceManagerBackup';
  version: number;
  exportedAt: string;
  includesPdfs: boolean;
  data: FullFinanceDataset;
}

export async function exportDatabaseToJson(
  includePdfs: boolean,
  customPasskey?: string
): Promise<EncryptedBackupArchive> {
  const passkeyToUse = customPasskey?.trim() || activeVaultPasskey;
  if (!passkeyToUse) {
    throw new Error('Vault passkey is required to encrypt the backup archive.');
  }

  const data = await initializeAndLoadAll();
  const payload: FullFinanceDataset = {
    ...data,
    pdfDocuments: includePdfs ? data.pdfDocuments : [],
  };

  const updatedSettings: AppSettings = {
    ...data.appSettings,
    lastBackupAt: new Date().toISOString(),
  };
  await saveAppSettings(updatedSettings);
  payload.appSettings = updatedSettings;

  const plainArchive: BackupArchive = {
    format: 'FamilyFinanceManagerBackup',
    version: 1,
    exportedAt: new Date().toISOString(),
    includesPdfs: includePdfs,
    data: payload,
  };

  return encryptBackupArchive(plainArchive, passkeyToUse);
}

export async function restoreDatabaseFromJson(
  rawJson: unknown,
  backupPasskey?: string
): Promise<{ ok: boolean; needsPasskey?: boolean; error?: string }> {
  try {
    let parsed: Partial<BackupArchive> | null = null;

    if (
      rawJson &&
      typeof rawJson === 'object' &&
      (rawJson as Partial<EncryptedBackupArchive>).format ===
        'FamilyFinanceEncryptedBackup'
    ) {
      const passkeyToUse = backupPasskey?.trim() || activeVaultPasskey;
      if (!passkeyToUse) {
        return {
          ok: false,
          needsPasskey: true,
          error: 'Enter the passkey used to encrypt this backup file.',
        };
      }
      try {
        parsed = await decryptBackupArchive(
          rawJson as EncryptedBackupArchive,
          passkeyToUse
        );
      } catch (decErr) {
        return {
          ok: false,
          needsPasskey: true,
          error:
            decErr instanceof Error
              ? decErr.message
              : 'Incorrect passkey for this encrypted backup.',
        };
      }
    } else {
      parsed = rawJson as Partial<BackupArchive>;
    }

    if (
      !parsed ||
      parsed.format !== 'FamilyFinanceManagerBackup' ||
      !parsed.data ||
      !Array.isArray(parsed.data.familyMembers) ||
      !Array.isArray(parsed.data.creditCards)
    ) {
      return {
        ok: false,
        error:
          'Invalid backup file format. Expected an encrypted or standard Family Finance backup JSON.',
      };
    }

    const db = await openDatabase();
    const d = parsed.data;

    await Promise.all(DATA_STORE_NAMES.map((s) => clearStore(db, s)));

    await Promise.all([
      putManyInStore(
        db,
        STORE_NAMES.FAMILY_MEMBERS,
        d.familyMembers.length ? d.familyMembers : INITIAL_FAMILY_MEMBERS
      ),
      putManyInStore(db, STORE_NAMES.CREDIT_CARDS, d.creditCards || []),
      putManyInStore(db, STORE_NAMES.PERSONAL_LOANS, d.personalLoans || []),
      putManyInStore(db, STORE_NAMES.BANK_ACCOUNTS, d.bankAccounts || []),
      putManyInStore(db, STORE_NAMES.MONTHLY_STATEMENTS, d.monthlyStatements || []),
      putManyInStore(db, STORE_NAMES.EMI_SCHEDULES, d.emiSchedules || []),
      putManyInStore(db, STORE_NAMES.PAYMENT_OBLIGATIONS, d.paymentObligations || []),
      putManyInStore(db, STORE_NAMES.TRANSACTIONS, d.transactions || []),
      putManyInStore(db, STORE_NAMES.REWARD_POINTS, d.rewardPointsLedger || []),
      putManyInStore(db, STORE_NAMES.PDF_DOCUMENTS, d.pdfDocuments || []),
      putManyInStore(db, STORE_NAMES.MONTHLY_SNAPSHOTS, d.monthlySnapshots || []),
      putInStore(
        db,
        STORE_NAMES.APP_SETTINGS,
        {
          ...DEFAULT_APP_SETTINGS,
          ...(d.appSettings || {}),
          id: 'app_settings',
          dbVersion: DB_VERSION,
        }
      ),
    ]);

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to restore backup.',
    };
  }
}

export async function resetToFreshJanuary2027(): Promise<void> {
  const db = await openDatabase();
  await Promise.all(DATA_STORE_NAMES.map((s) => clearStore(db, s)));
  await putManyInStore(db, STORE_NAMES.FAMILY_MEMBERS, INITIAL_FAMILY_MEMBERS);
  await putManyInStore(db, STORE_NAMES.CREDIT_CARDS, getInitialCreditCards());
  await putInStore(db, STORE_NAMES.APP_SETTINGS, DEFAULT_APP_SETTINGS);
}

export async function estimateStorageQuota(): Promise<{
  usedBytes: number | null;
  quotaBytes: number | null;
}> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage ?? null,
        quotaBytes: est.quota ?? null,
      };
    } catch {
      return { usedBytes: null, quotaBytes: null };
    }
  }
  return { usedBytes: null, quotaBytes: null };
}

import { useCallback, useEffect, useState } from 'react';
import {
  changeVaultPasskey,
  closeMonthlyPaymentCycle,
  confirmPaymentObligation,
  deleteBankAccount,
  deleteCreditCard,
  exportDatabaseToJson,
  FullFinanceDataset,
  getVaultBootstrapState,
  initializeAndLoadAll,
  isVaultUnlocked,
  lockVault,
  resetToFreshJanuary2027,
  restoreDatabaseFromJson,
  saveAppSettings,
  saveBankAccount,
  saveCreditCard,
  saveCreditCardStatementAndObligation,
  savePdfDocument,
  savePersonalLoanAndSchedule,
  setupVaultPasskey,
  unlockVaultWithPasskey,
} from './db/database';
import {
  BankAccount,
  CreditCard,
  FamilyMemberId,
  MonthlyStatement,
  NavSection,
  PaymentObligation,
  PdfDocumentRecord,
  PersonalLoan,
  ScopeFilter,
} from './types/finance';
import { TopNavHeader } from './components/TopNavHeader';
import { VaultLockScreen } from './components/VaultLockScreen';
import { DashboardView } from './components/views/DashboardView';
import { FamilyMembersView } from './components/views/FamilyMembersView';
import { CardsView } from './components/views/CardsView';
import { PersonalLoansView } from './components/views/PersonalLoansView';
import { BankAccountsView } from './components/views/BankAccountsView';
import { MonthlyPaymentsView } from './components/views/MonthlyPaymentsView';
import { TransactionsView } from './components/views/TransactionsView';
import { RewardPointsView } from './components/views/RewardPointsView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';
import { PaymentConfirmModal } from './components/modals/PaymentConfirmModal';
import { PdfStatementModal } from './components/modals/PdfStatementModal';
import { KfsLoanModal } from './components/modals/KfsLoanModal';
import { PaidAllModal } from './components/modals/PaidAllModal';

export default function App() {
  const [vaultPhase, setVaultPhase] = useState<'checking' | 'setup' | 'unlock' | 'unlocked'>('checking');
  const [hasLegacyPlaintext, setHasLegacyPlaintext] = useState(false);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState(false);
  const [, setServerToken] = useState<string | null>(null);

  const [data, setData] = useState<FullFinanceDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');

  // Selection & Modal states
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [addCardModalOpen, setAddCardModalOpen] = useState(false);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [statementTargetCard, setStatementTargetCard] =
    useState<CreditCard | null>(null);
  const [kfsModalOpen, setKfsModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<PersonalLoan | null>(null);
  const [payingObligation, setPayingObligation] =
    useState<PaymentObligation | null>(null);
  const [paidAllModalOpen, setPaidAllModalOpen] = useState(false);

  const reloadData = useCallback(async () => {
    try {
      if (!isVaultUnlocked()) {
        return;
      }
      const loaded = await initializeAndLoadAll();
      setData(loaded);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to initialize local encrypted IndexedDB storage.'
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        try {
          const resp = await fetch('/api/vault/status');
          const contentType = resp.headers.get('content-type') || '';
          if (resp.ok && contentType.includes('application/json')) {
            const st = await resp.json();
            if (active && typeof st?.envPasscodeConfigured === 'boolean') {
              setEnvPasscodeConfigured(st.envPasscodeConfigured);
            }
          }
        } catch {
          // Offline / static preview without Express API — client WebCrypto vault handles everything
        }

        const boot = await getVaultBootstrapState();
        if (!active) return;
        setHasLegacyPlaintext(boot.hasLegacyPlaintextData);
        if (isVaultUnlocked()) {
          setVaultPhase('unlocked');
          await reloadData();
        } else {
          setVaultPhase(boot.configured ? 'unlock' : 'setup');
        }
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Failed to check encrypted database state.'
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadData]);

  const verifyWithServerIfAvailable = async (
    passkey: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await fetch('/api/vault/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passkey }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (
        resp.status === 404 ||
        resp.status === 405 ||
        !contentType.includes('application/json')
      ) {
        // Static deployment (e.g. Vercel without serverless API route)
        return { ok: true };
      }
      const body = await resp.json();
      if (!resp.ok || !body?.ok) {
        return { ok: false, error: body?.error || 'Passkey rejected by server.' };
      }
      if (body.token) {
        setServerToken(body.token);
      }
      return { ok: true };
    } catch {
      // Offline / static environment without backend server
      return { ok: true };
    }
  };

  const handleCompleteVaultSetup = async (
    passkey: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (envPasscodeConfigured) {
      const srv = await verifyWithServerIfAvailable(passkey);
      if (!srv.ok) return srv;
    } else {
      await verifyWithServerIfAvailable(passkey);
    }
    await setupVaultPasskey(passkey);
    setVaultPhase('unlocked');
    await reloadData();
    return { ok: true };
  };

  const handleUnlockVault = async (
    passkey: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (envPasscodeConfigured) {
      const srv = await verifyWithServerIfAvailable(passkey);
      if (!srv.ok) return srv;
    } else {
      await verifyWithServerIfAvailable(passkey);
    }
    const res = await unlockVaultWithPasskey(passkey);
    if (!res.ok) return res;
    setVaultPhase('unlocked');
    await reloadData();
    return { ok: true };
  };

  const handleLockVault = () => {
    lockVault();
    setServerToken(null);
    setData(null);
    setSelectedCardId(null);
    setVaultPhase('unlock');
  };

  const handleChangePeriod = async (newPeriod: string) => {
    if (!data) return;
    const updated = { ...data.appSettings, activePeriod: newPeriod };
    await saveAppSettings(updated);
    setData({ ...data, appSettings: updated });
  };

  const handleChangeScope = async (newScope: ScopeFilter) => {
    if (!data) return;
    const updated = { ...data.appSettings, activeScope: newScope };
    await saveAppSettings(updated);
    setData({ ...data, appSettings: updated });
  };

  const handleSaveCard = async (card: CreditCard) => {
    await saveCreditCard(card);
    await reloadData();
  };

  const handleDeleteCard = async (cardId: string) => {
    await deleteCreditCard(cardId);
    await reloadData();
  };

  const handleSaveStatement = async (params: {
    statement: MonthlyStatement;
    pdfDocument: PdfDocumentRecord | null;
    rewardSourceLabel: string;
  }) => {
    if (!statementTargetCard) {
      return { ok: false, error: 'No target credit card selected.' };
    }
    if (params.pdfDocument) {
      await savePdfDocument(params.pdfDocument);
    }
    const res = await saveCreditCardStatementAndObligation(
      params.statement,
      statementTargetCard,
      params.rewardSourceLabel
    );
    if (res.ok) {
      await reloadData();
    }
    return res;
  };

  const handleSaveLoan = async (
    loan: PersonalLoan,
    kfsPdf: PdfDocumentRecord | null
  ) => {
    if (kfsPdf) {
      await savePdfDocument(kfsPdf);
    }
    await savePersonalLoanAndSchedule(loan);
    await reloadData();
  };

  const handleSaveBankAccount = async (account: BankAccount) => {
    await saveBankAccount(account);
    await reloadData();
  };

  const handleDeleteBankAccount = async (accountId: string) => {
    await deleteBankAccount(accountId);
    await reloadData();
  };

  const handleConfirmPayment = async (payload: {
    obligationId: string;
    amount: number;
    paymentDate: string;
    sourceBankAccountId: string | null;
    sourceBankAccountLabel: string;
    notes: string;
    isCustomAmount: boolean;
    submissionToken: string;
  }) => {
    const res = await confirmPaymentObligation(payload);
    if (res.ok) {
      await reloadData();
    }
    return res;
  };

  const handleCloseMonthPaidAll = async (params: {
    overrideUnpaid: boolean;
    overrideReason: string;
  }) => {
    if (!data) return { ok: false, error: 'Database not ready.' };
    const monthObs = data.paymentObligations.filter(
      (o) => o.billingMonth === data.appSettings.activePeriod
    );
    const res = await closeMonthlyPaymentCycle({
      billingMonth: data.appSettings.activePeriod,
      obligations: monthObs,
      familyMembers: data.familyMembers,
      overrideUnpaid: params.overrideUnpaid,
      overrideReason: params.overrideReason,
    });
    if (res.ok) {
      await reloadData();
    }
    return res;
  };

  const handleExportBackup = async (includePdfs: boolean, customPasskey?: string) => {
    const archive = await exportDatabaseToJson(includePdfs, customPasskey);
    const blob = new Blob([JSON.stringify(archive, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `family-finance-encrypted-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    await reloadData();
  };

  const handleRestoreBackup = async (jsonObj: unknown, backupPasskey?: string) => {
    const res = await restoreDatabaseFromJson(jsonObj, backupPasskey);
    if (res.ok) {
      await reloadData();
    }
    return res;
  };

  const handleResetAllData = async () => {
    await resetToFreshJanuary2027();
    setSelectedCardId(null);
    await reloadData();
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#ECEEF2] p-6">
        <div className="glossy-card border-red-200 rounded-2xl p-6 max-w-md space-y-3">
          <h1 className="font-display text-lg font-semibold text-red-700">
            Local Database Error
          </h1>
          <p className="text-sm text-zinc-600">{loadError}</p>
          <button
            type="button"
            onClick={reloadData}
            className="px-4 py-2 text-xs font-medium rounded-full glossy-btn-dark cursor-pointer"
          >
            Retry Opening IndexedDB
          </button>
        </div>
      </div>
    );
  }

  if (vaultPhase === 'setup' || vaultPhase === 'unlock') {
    return (
      <VaultLockScreen
        mode={vaultPhase}
        hasLegacyPlaintextData={hasLegacyPlaintext}
        envPasscodeConfigured={envPasscodeConfigured}
        onCompleteSetup={handleCompleteVaultSetup}
        onUnlock={handleUnlockVault}
      />
    );
  }

  if (vaultPhase === 'checking' || !data) {
    return (
      <div className="min-h-screen bg-[#ECEEF2] p-3 sm:p-5 lg:p-7">
        <div className="max-w-[1440px] mx-auto glossy-shell rounded-[28px] p-4 sm:p-6 lg:p-8 space-y-6">
          <div className="h-11 w-full bg-white border border-zinc-200 rounded-full animate-pulse" />
          <div className="h-9 w-64 bg-zinc-200/70 rounded-xl animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 h-60 glossy-card rounded-2xl animate-pulse" />
            <div className="lg:col-span-6 grid grid-cols-2 gap-4">
              <div className="h-28 glossy-card rounded-2xl animate-pulse" />
              <div className="h-28 glossy-card rounded-2xl animate-pulse" />
              <div className="h-28 glossy-card rounded-2xl animate-pulse" />
              <div className="h-28 glossy-orange-card rounded-2xl animate-pulse" />
            </div>
          </div>
          <div className="h-64 glossy-card rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  const {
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
  } = data;

  // Contextual single primary CTA in Header
  let primaryActionLabel: string | undefined;
  let onPrimaryAction: (() => void) | undefined;

  if (activeNav === 'dashboard' || activeNav === 'payments') {
    primaryActionLabel = 'Add Card Statement';
    onPrimaryAction = () => setActiveNav('cards');
  } else if (activeNav === 'cards') {
    primaryActionLabel = 'Add Credit Card';
    onPrimaryAction = () => setAddCardModalOpen(true);
  } else if (activeNav === 'loans') {
    primaryActionLabel = 'Add Personal Loan';
    onPrimaryAction = () => {
      setEditingLoan(null);
      setKfsModalOpen(true);
    };
  } else if (activeNav === 'banks') {
    primaryActionLabel = 'Add Bank Account';
    onPrimaryAction = () => setBankModalOpen(true);
  }

  return (
    <div className="min-h-screen bg-[#ECEEF2] text-zinc-900 p-2.5 sm:p-5 lg:p-7">
      <div className="max-w-[1440px] mx-auto glossy-shell rounded-[24px] sm:rounded-[28px] p-4 sm:p-6 lg:p-8 space-y-6">
        <TopNavHeader
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          activePeriod={appSettings.activePeriod}
          onChangePeriod={handleChangePeriod}
          familyMembers={familyMembers}
          activeScope={appSettings.activeScope}
          onChangeScope={handleChangeScope}
          primaryActionLabel={primaryActionLabel}
          onPrimaryAction={onPrimaryAction}
          onLockVault={handleLockVault}
        />

        <main>
          {activeNav === 'dashboard' && (
            <DashboardView
              activePeriod={appSettings.activePeriod}
              activeScope={appSettings.activeScope}
              familyMembers={familyMembers}
              creditCards={creditCards}
              personalLoans={personalLoans}
              emiSchedules={emiSchedules}
              bankAccounts={bankAccounts}
              monthlyStatements={monthlyStatements}
              obligations={paymentObligations}
              transactions={transactions}
              onNavigate={setActiveNav}
              onSelectCardFromDashboard={(cardId) => {
                setSelectedCardId(cardId);
                setActiveNav('cards');
              }}
              onQuickConfirmPayment={handleConfirmPayment}
            />
          )}

            {activeNav === 'family' && (
              <FamilyMembersView
                activePeriod={appSettings.activePeriod}
                familyMembers={familyMembers}
                creditCards={creditCards}
                personalLoans={personalLoans}
                bankAccounts={bankAccounts}
                emiSchedules={emiSchedules}
                obligations={paymentObligations}
                transactions={transactions}
                onSwitchToMemberDashboard={async (memberId: FamilyMemberId) => {
                  await handleChangeScope(memberId);
                  setActiveNav('dashboard');
                }}
                onNavigate={setActiveNav}
              />
            )}

            {activeNav === 'cards' && (
              <CardsView
                activePeriod={appSettings.activePeriod}
                activeScope={appSettings.activeScope}
                selectedCardId={selectedCardId}
                onSelectCard={setSelectedCardId}
                familyMembers={familyMembers}
                creditCards={creditCards}
                bankAccounts={bankAccounts}
                monthlyStatements={monthlyStatements}
                obligations={paymentObligations}
                transactions={transactions}
                pdfDocuments={pdfDocuments}
                onSaveCard={handleSaveCard}
                onDeleteCard={handleDeleteCard}
                onOpenStatementModal={(card) => setStatementTargetCard(card)}
                onOpenAddCardModal={addCardModalOpen}
                onCloseAddCardModal={() => setAddCardModalOpen(false)}
                onTriggerAddCardModal={() => setAddCardModalOpen(true)}
              />
            )}

            {activeNav === 'loans' && (
              <PersonalLoansView
                activeScope={appSettings.activeScope}
                familyMembers={familyMembers}
                personalLoans={personalLoans}
                emiSchedules={emiSchedules}
                bankAccounts={bankAccounts}
                onOpenAddLoan={() => {
                  setEditingLoan(null);
                  setKfsModalOpen(true);
                }}
                onEditLoan={(loan) => {
                  setEditingLoan(loan);
                  setKfsModalOpen(true);
                }}
              />
            )}

            {activeNav === 'banks' && (
              <BankAccountsView
                activeScope={appSettings.activeScope}
                familyMembers={familyMembers}
                bankAccounts={bankAccounts}
                creditCards={creditCards}
                personalLoans={personalLoans}
                onSaveAccount={handleSaveBankAccount}
                onDeleteAccount={handleDeleteBankAccount}
                modalOpen={bankModalOpen}
                onOpenModal={() => setBankModalOpen(true)}
                onCloseModal={() => setBankModalOpen(false)}
              />
            )}

            {activeNav === 'payments' && (
              <MonthlyPaymentsView
                activePeriod={appSettings.activePeriod}
                onChangePeriod={handleChangePeriod}
                activeScope={appSettings.activeScope}
                familyMembers={familyMembers}
                creditCards={creditCards}
                personalLoans={personalLoans}
                bankAccounts={bankAccounts}
                obligations={paymentObligations}
                transactions={transactions}
                monthlySnapshots={monthlySnapshots}
                onOpenMarkPaid={(ob) => setPayingObligation(ob)}
                onOpenPaidAll={() => setPaidAllModalOpen(true)}
              />
            )}

            {activeNav === 'transactions' && (
              <TransactionsView
                activeScope={appSettings.activeScope}
                familyMembers={familyMembers}
                creditCards={creditCards}
                personalLoans={personalLoans}
                bankAccounts={bankAccounts}
                transactions={transactions}
              />
            )}

            {activeNav === 'rewards' && (
              <RewardPointsView
                activeScope={appSettings.activeScope}
                familyMembers={familyMembers}
                creditCards={creditCards}
                rewardPointsLedger={rewardPointsLedger}
                onOpenCard={(cardId) => {
                  setSelectedCardId(cardId);
                  setActiveNav('cards');
                }}
              />
            )}

            {activeNav === 'reports' && (
              <ReportsView
                activePeriod={appSettings.activePeriod}
                activeScope={appSettings.activeScope}
                familyMembers={familyMembers}
                personalLoans={personalLoans}
                emiSchedules={emiSchedules}
                obligations={paymentObligations}
                transactions={transactions}
              />
            )}

            {activeNav === 'settings' && (
              <SettingsView
                appSettings={appSettings}
                pdfCount={pdfDocuments.length}
                onExportBackup={handleExportBackup}
                onRestoreBackup={handleRestoreBackup}
                onResetAllData={handleResetAllData}
                onChangePasskey={changeVaultPasskey}
                onLockVault={handleLockVault}
              />
            )}
        </main>
      </div>

      {/* Modals */}
      {payingObligation && (
        <PaymentConfirmModal
          obligation={payingObligation}
          bankAccounts={bankAccounts}
          familyMembers={familyMembers}
          onClose={() => setPayingObligation(null)}
          onConfirm={handleConfirmPayment}
        />
      )}

      {statementTargetCard && (
        <PdfStatementModal
          card={statementTargetCard}
          activePeriod={appSettings.activePeriod}
          bankAccounts={bankAccounts}
          familyMembers={familyMembers}
          onClose={() => setStatementTargetCard(null)}
          onSaveStatement={handleSaveStatement}
        />
      )}

      {kfsModalOpen && (
        <KfsLoanModal
          bankAccounts={bankAccounts}
          familyMembers={familyMembers}
          initialScope={appSettings.activeScope}
          editingLoan={editingLoan}
          onClose={() => {
            setKfsModalOpen(false);
            setEditingLoan(null);
          }}
          onSaveLoan={handleSaveLoan}
        />
      )}

      {paidAllModalOpen && (
        <PaidAllModal
          billingMonth={appSettings.activePeriod}
          obligations={paymentObligations.filter(
            (o) => o.billingMonth === appSettings.activePeriod
          )}
          familyMembers={familyMembers}
          onClose={() => setPaidAllModalOpen(false)}
          onConfirmCloseMonth={handleCloseMonthPaidAll}
        />
      )}
    </div>
  );
}

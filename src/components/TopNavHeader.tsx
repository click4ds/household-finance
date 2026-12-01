import React, { useState } from 'react';
import {
  Award,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  LayoutGrid,
  Lock,
  Menu,
  Plus,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { FamilyMember, NavSection, ScopeFilter } from '../types/finance';
import {
  addMonthsToPeriod,
  formatPeriodLabel,
} from '../utils/calculations';

interface TopNavHeaderProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  activePeriod: string;
  onChangePeriod: (period: string) => void;
  familyMembers: FamilyMember[];
  activeScope: ScopeFilter;
  onChangeScope: (scope: ScopeFilter) => void;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  onLockVault?: () => void;
}

const PRIMARY_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'cards', label: 'Cards', icon: CreditCard },
  { id: 'loans', label: 'Loans', icon: Landmark },
  { id: 'payments', label: 'Payments', icon: Calendar },
  { id: 'transactions', label: 'Transactions', icon: Wallet },
  { id: 'reports', label: 'Reports', icon: Award },
];

const SECONDARY_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'family', label: 'Members', icon: Users },
  { id: 'banks', label: 'Bank Accounts', icon: Building2 },
  { id: 'rewards', label: 'Rewards', icon: Award },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const HEADER_META: Record<NavSection, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Financial Overview',
    subtitle: 'Centralized household obligations, card bills, EMIs, and verified payments in INR.',
  },
  family: {
    title: 'Family Members',
    subtitle: 'Independent financial profiles and debt summaries for KK, DS, and NS.',
  },
  cards: {
    title: 'Credit Card Register',
    subtitle: 'Manage card ownership, credit limits, statement PDFs, and billing cycles.',
  },
  loans: {
    title: 'Personal Loans & KFS',
    subtitle: 'Upload Key Fact Statements, inspect borrowing costs, and track EMI amortization.',
  },
  banks: {
    title: 'Bank Accounts',
    subtitle: 'Funding accounts linked to monthly card bills and EMI obligations.',
  },
  payments: {
    title: 'Monthly Payments',
    subtitle: 'Review scheduled bills and EMIs, confirm payments, and close monthly cycles.',
  },
  transactions: {
    title: 'Transaction Ledger',
    subtitle: 'Immutable history of all confirmed credit card and personal loan payments.',
  },
  rewards: {
    title: 'Reward Points',
    subtitle: 'Track earned, redeemed, available, and expiring reward balances across cards.',
  },
  reports: {
    title: 'Reports & Analytics',
    subtitle: 'Monthly, annual, and member-wise payment breakdowns from verified records.',
  },
  settings: {
    title: 'Settings & Backups',
    subtitle: 'Export JSON backups, restore local IndexedDB data, and run verification tests.',
  },
};

export const TopNavHeader: React.FC<TopNavHeaderProps> = ({
  activeNav,
  onSelectNav,
  activePeriod,
  onChangePeriod,
  familyMembers,
  activeScope,
  onChangeScope,
  primaryActionLabel,
  onPrimaryAction,
  onLockVault,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeMember = familyMembers.find((m) => m.id === activeScope);
  const meta = HEADER_META[activeNav];

  return (
    <header className="space-y-4 sm:space-y-5 min-w-0">
      {/* Row 1: Top Glossy Navigation Bar */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 min-w-0">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectNav('dashboard')}
          className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0 cursor-pointer"
        >
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F95B1A] text-white flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_8px_rgba(249,91,26,0.28)] shrink-0">
            <Wallet className="w-4 h-4" />
          </span>
          <span className="font-display font-bold text-sm sm:text-base text-zinc-900 tracking-tight whitespace-nowrap">
            Family Finance
          </span>
        </button>

        {/* Center Primary Pill-Bar Navigation (Desktop) */}
        <nav
          aria-label="Primary workspace navigation"
          className="hidden xl:flex items-center gap-1 p-1 rounded-full bg-white border border-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_2px_8px_rgba(24,24,27,0.04)]"
        >
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#18181B] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                {isActive && <Icon className="w-3.5 h-3.5 shrink-0" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Utility Icons + Desktop Family Member Scope Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5">
            {SECONDARY_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNav(item.id)}
                  title={item.label}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,1)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden 2xl:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Desktop/Tablet Active Family Member Profile Switcher */}
          <div className="hidden sm:flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-full bg-white border border-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_2px_6px_rgba(24,24,27,0.03)]">
            <span
              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
              style={{
                backgroundColor: activeMember
                  ? activeMember.accentColor
                  : '#F95B1A',
              }}
            >
              {activeMember ? activeMember.shortCode : 'ALL'}
            </span>
            <select
              aria-label="Active family member profile"
              value={activeScope}
              onChange={(e) => onChangeScope(e.target.value as ScopeFilter)}
              className="text-xs font-medium text-zinc-800 bg-transparent focus:outline-none cursor-pointer pr-1 max-w-[165px]"
            >
              <option value="all">Combined Family</option>
              {familyMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.shortCode})
                </option>
              ))}
            </select>
          </div>

          {onLockVault && (
            <button
              type="button"
              onClick={onLockVault}
              title="Lock Encrypted Vault"
              aria-label="Lock Encrypted Vault"
              className="inline-flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 px-2.5 sm:px-3 py-2 rounded-full text-xs font-medium bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,1)] transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#F95B1A] shrink-0" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="xl:hidden min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-full bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" />
            ) : (
              <Menu className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Dedicated Full-Width Mobile Family Member Profile Bar (< sm) so nothing overflows */}
        <div className="sm:hidden w-full flex items-center gap-2.5 px-2.5 py-2 rounded-full bg-white border border-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_2px_6px_rgba(24,24,27,0.03)]">
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
            style={{
              backgroundColor: activeMember
                ? activeMember.accentColor
                : '#F95B1A',
            }}
          >
            {activeMember ? activeMember.shortCode : 'ALL'}
          </span>
          <select
            aria-label="Active family member profile (mobile)"
            value={activeScope}
            onChange={(e) => onChangeScope(e.target.value as ScopeFilter)}
            className="flex-1 min-w-0 text-xs font-medium text-zinc-800 bg-transparent focus:outline-none cursor-pointer"
          >
            <option value="all">Combined Family (KK · DS · NS)</option>
            {familyMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.shortCode})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Responsive Drawer Strip for < xl viewports */}
      {mobileMenuOpen && (
        <div className="xl:hidden glossy-card rounded-2xl p-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[...PRIMARY_NAV, ...SECONDARY_NAV].map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#18181B] text-white'
                    : 'bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Row 2: Page Title + Billing Month Switcher + Contextual Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 pt-1">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-[28px] font-bold text-zinc-900 tracking-tight leading-tight">
            {meta.title}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1 leading-relaxed">
            {meta.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Month Selector (freely navigates backwards & forwards across Dec 2026, Jan 2027, etc.) */}
          <div className="inline-flex items-center gap-1 bg-white border border-zinc-200 rounded-full px-1.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_1px_4px_rgba(24,24,27,0.04)]">
            <button
              type="button"
              onClick={() => onChangePeriod(addMonthsToPeriod(activePeriod, -1))}
              className="w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              aria-label="Previous billing month"
              title="Previous month (e.g. December 2026)"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <label className="px-2 text-xs font-semibold text-zinc-800 tabular-nums whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer">
              <Calendar className="w-3.5 h-3.5 text-[#F95B1A] shrink-0" />
              <span>{formatPeriodLabel(activePeriod)}</span>
              <input
                type="month"
                aria-label="Jump to billing month"
                value={activePeriod}
                onChange={(e) => e.target.value && onChangePeriod(e.target.value)}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => onChangePeriod(addMonthsToPeriod(activePeriod, 1))}
              className="w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              aria-label="Next billing month"
              title="Next month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-semibold rounded-full glossy-btn-dark transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{primaryActionLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 3: Quick Sub-Navigation Single-Row Capsule (Cleanly scrollable on mobile, never deforms into multi-line oval) */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 min-w-0">
        <div className="w-full lg:w-auto max-w-full flex flex-nowrap items-center gap-1 p-1 rounded-full bg-zinc-200/75 overflow-x-auto no-scrollbar">
          {(
            [
              ['dashboard', 'Overview'],
              ['payments', 'Monthly Schedule'],
              ['cards', 'Cards'],
              ['loans', 'Personal Loans'],
              ['banks', 'Bank Accounts'],
              ['transactions', 'Transactions'],
              ['rewards', 'Rewards'],
              ['family', 'Members'],
              ['reports', 'Reports'],
            ] as const
          ).map(([id, label]) => {
            const active = activeNav === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectNav(id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="text-xs text-zinc-500 hidden sm:flex items-center gap-2 shrink-0">
          <span>Active Scope:</span>
          <span className="font-semibold text-zinc-800">
            {activeMember ? `${activeMember.name} (${activeMember.shortCode})` : 'Combined Family (KK · DS · NS)'}
          </span>
        </div>
      </div>
    </header>
  );
};

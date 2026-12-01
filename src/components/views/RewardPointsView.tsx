import React, { useMemo } from 'react';
import { AlertTriangle, Award } from 'lucide-react';
import {
  CreditCard,
  FamilyMember,
  RewardPointsEntry,
  ScopeFilter,
} from '../../types/finance';
import { formatDateDisplay } from '../../utils/calculations';

interface RewardPointsViewProps {
  activeScope: ScopeFilter;
  familyMembers: FamilyMember[];
  creditCards: CreditCard[];
  rewardPointsLedger: RewardPointsEntry[];
  onOpenCard: (cardId: string) => void;
}

export const RewardPointsView: React.FC<RewardPointsViewProps> = ({
  activeScope,
  familyMembers,
  creditCards,
  rewardPointsLedger,
  onOpenCard,
}) => {
  const scopedCards = useMemo(
    () =>
      creditCards.filter((c) =>
        activeScope === 'all' ? true : c.holderId === activeScope
      ),
    [creditCards, activeScope]
  );

  const cardSummaries = useMemo(() => {
    return scopedCards.map((card) => {
      const entries = rewardPointsLedger
        .filter((r) => r.cardId === card.id)
        .sort((a, b) => b.asOfDate.localeCompare(a.asOfDate));
      const latest = entries[0] || null;
      const available =
        latest?.availablePoints ?? card.rewardPointsBalance ?? null;
      const expiryDate = latest?.expiryDisclosed
        ? latest.expirationDate
        : card.rewardExpiryDisclosed
        ? card.rewardExpiryDate
        : null;
      const expiryDisclosed =
        Boolean(latest?.expiryDisclosed || card.rewardExpiryDisclosed);

      return {
        card,
        latest,
        available,
        earned: latest?.earnedPoints ?? null,
        redeemed: latest?.redeemedPoints ?? null,
        expiring: latest?.expiringPoints ?? null,
        expiryDate,
        expiryDisclosed,
        sourceLabel: latest?.sourceLabel || (available !== null ? 'Card Profile' : 'No statement yet'),
      };
    });
  }, [scopedCards, rewardPointsLedger]);

  const expiringAlerts = useMemo(() => {
    const nowMs = Date.now();
    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
    return cardSummaries.filter((item) => {
      if (!item.expiryDisclosed || !item.expiryDate) return false;
      const expMs = new Date(`${item.expiryDate}T00:00:00`).getTime();
      return !Number.isNaN(expMs) && expMs - nowMs <= sixtyDaysMs;
    });
  }, [cardSummaries]);

  const totalKnownPoints = cardSummaries.reduce(
    (s, item) => s + (item.available ?? 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-zinc-900">
            Reward Points &amp; Expiration Tracking
          </h2>
          <p className="text-xs text-zinc-500">
            Tracks reward balances and expirations disclosed in card statements. Undisclosed expiries are shown explicitly as Unavailable.
          </p>
        </div>

        <div className="glossy-card rounded-2xl px-4 py-2.5 flex items-center gap-3">
          <span className="w-9 h-9 rounded-full bg-[#FFF0E8] text-[#F95B1A] flex items-center justify-center">
            <Award className="w-4 h-4" />
          </span>
          <div>
            <div className="text-[11px] text-zinc-500">Total Known Points</div>
            <div className="font-mono text-base font-semibold text-zinc-900 tabular-nums">
              {totalKnownPoints.toLocaleString('en-IN')} pts
            </div>
          </div>
        </div>
      </div>

      {expiringAlerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            <span>Reward Points Approaching Expiration</span>
          </div>
          {expiringAlerts.map((item) => (
            <div key={item.card.id} className="text-xs text-amber-800">
              • <strong>{item.card.cardName}</strong>:{' '}
              {item.expiring !== null
                ? `${item.expiring.toLocaleString('en-IN')} points`
                : 'Points'}{' '}
              expiring on {formatDateDisplay(item.expiryDate)}.
            </div>
          ))}
        </div>
      )}

      <div className="glossy-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th className="py-3 px-4 font-medium">Card Name</th>
                <th className="py-3 px-4 font-medium">Family Member</th>
                <th className="py-3 px-4 font-medium text-right">Available</th>
                <th className="py-3 px-4 font-medium text-right">Earned</th>
                <th className="py-3 px-4 font-medium text-right">Redeemed</th>
                <th className="py-3 px-4 font-medium text-right">Expiring</th>
                <th className="py-3 px-4 font-medium">Expiration Date</th>
                <th className="py-3 px-4 font-medium">Source Statement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {cardSummaries.map((item) => {
                const holder = familyMembers.find(
                  (m) => m.id === item.card.holderId
                );
                return (
                  <tr
                    key={item.card.id}
                    onClick={() => onOpenCard(item.card.id)}
                    className="hover:bg-zinc-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-zinc-900">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: item.card.colorHex }}
                        />
                        <span>{item.card.cardName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-zinc-700">
                      {holder ? `${holder.name} (${holder.shortCode})` : 'Unassigned'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                      {item.available !== null
                        ? item.available.toLocaleString('en-IN')
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums">
                      {item.earned !== null
                        ? `+${item.earned.toLocaleString('en-IN')}`
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-zinc-600 tabular-nums">
                      {item.redeemed !== null
                        ? item.redeemed.toLocaleString('en-IN')
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#F95B1A] tabular-nums">
                      {item.expiring !== null
                        ? item.expiring.toLocaleString('en-IN')
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-zinc-600">
                      {item.expiryDisclosed && item.expiryDate
                        ? formatDateDisplay(item.expiryDate)
                        : 'Unavailable (not disclosed)'}
                    </td>
                    <td className="py-3 px-4 text-zinc-500">
                      {item.sourceLabel}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

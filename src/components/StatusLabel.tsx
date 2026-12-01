import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MinusCircle,
  CircleDot,
  CalendarClock,
} from 'lucide-react';
import { PaymentStatus } from '../types/finance';

interface StatusLabelProps {
  status: PaymentStatus | 'Pending';
  className?: string;
}

export const StatusLabel: React.FC<StatusLabelProps> = ({ status, className = '' }) => {
  switch (status) {
    case 'Paid':
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap ${className}`}>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Paid</span>
        </span>
      );
    case 'Overdue':
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-red-600 whitespace-nowrap ${className}`}>
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Overdue</span>
        </span>
      );
    case 'Due':
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap ${className}`}>
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Due</span>
        </span>
      );
    case 'Partially Paid':
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#F95B1A] whitespace-nowrap ${className}`}>
          <CircleDot className="w-3.5 h-3.5 shrink-0" />
          <span>Partially Paid</span>
        </span>
      );
    case 'Cancelled':
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 whitespace-nowrap ${className}`}>
          <MinusCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Cancelled</span>
        </span>
      );
    case 'Upcoming':
    case 'Pending':
    default:
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 whitespace-nowrap ${className}`}>
          <CalendarClock className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
  }
};

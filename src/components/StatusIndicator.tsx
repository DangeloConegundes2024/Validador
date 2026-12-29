import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { ValidationStatus } from '../types/domain';
import { getStatusLabel } from '../utils/formatters';

interface StatusIndicatorProps {
  status: ValidationStatus;
  size?: 'sm' | 'md';
}

export function StatusIndicator({ status, size = 'md' }: StatusIndicatorProps) {
  const textSize = size === 'sm' ? 'text-xs' : 'text-[13px]';
  const iconSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  if (status === 'approved') {
    return (
      <span className={`inline-flex items-center gap-1.5 font-semibold text-emerald-700 whitespace-nowrap ${textSize}`}>
        <CheckCircle2 className={`${iconSize} shrink-0`} strokeWidth={2} />
        {getStatusLabel(status)}
      </span>
    );
  }

  if (status === 'rejected') {
    return (
      <span className={`inline-flex items-center gap-1.5 font-semibold text-[#C62828] whitespace-nowrap ${textSize}`}>
        <XCircle className={`${iconSize} shrink-0`} strokeWidth={2} />
        {getStatusLabel(status)}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold text-amber-700 whitespace-nowrap ${textSize}`}>
      <Clock className={`${iconSize} shrink-0`} strokeWidth={2} />
      {getStatusLabel(status)}
    </span>
  );
}

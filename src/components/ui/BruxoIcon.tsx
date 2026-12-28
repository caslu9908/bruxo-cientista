import { Brain } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BruxoIconProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-7 w-7 rounded-lg', icon: 'h-4 w-4' },
  md: { box: 'h-11 w-11 rounded-xl', icon: 'h-6 w-6' },
  lg: { box: 'h-16 w-16 rounded-2xl', icon: 'h-9 w-9' },
};

export function BruxoIcon({ size = 'sm', className }: BruxoIconProps) {
  const s = SIZE_MAP[size];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-black border border-obsidian-700/90 dark:border-brown-700/40 shadow-sm',
        s.box,
        className
      )}
      aria-hidden
    >
      <Brain className={cn('text-white', s.icon)} strokeWidth={1.75} />
    </span>
  );
}

import React from 'react';
import type { TaskPriority } from '../types/teamhub';
import { Icon } from './SafeMedia';

export const PRIORITY_LEVELS: TaskPriority[] = ['High', 'Medium', 'Low'];

const BADGE_STYLES: Record<
  TaskPriority,
  {
    icon: string;
    container: string;
    activeSegment: string;
    dotColor: string;
  }
> = {
  High: {
    icon: 'keyboard_double_arrow_up',
    container: 'bg-red-50/90 text-red-700 border-red-200/90',
    activeSegment: 'bg-red-50 text-red-700 border-red-300 shadow-xs',
    dotColor: 'text-red-600',
  },
  Medium: {
    icon: 'drag_handle',
    container: 'bg-amber-50/90 text-amber-800 border-amber-200/90',
    activeSegment: 'bg-amber-50 text-amber-800 border-amber-300 shadow-xs',
    dotColor: 'text-amber-600',
  },
  Low: {
    icon: 'keyboard_arrow_down',
    container: 'bg-slate-100/90 text-slate-700 border-slate-200/90',
    activeSegment: 'bg-slate-100 text-slate-800 border-slate-300 shadow-xs',
    dotColor: 'text-slate-500',
  },
};

interface PriorityBadgeProps {
  priority: TaskPriority;
  onClick?: () => void;
  title?: string;
  ariaLabel?: string;
  compact?: boolean;
}

export const PriorityBadge: React.FC<PriorityBadgeProps> = ({
  priority,
  onClick,
  title,
  ariaLabel,
  compact = false,
}) => {
  const safePriority: TaskPriority = priority in BADGE_STYLES ? priority : 'Medium';
  const style = BADGE_STYLES[safePriority];
  const baseClass = `inline-flex items-center gap-1 rounded-md border font-label font-semibold whitespace-nowrap shrink-0 backdrop-blur-xs transition-all ${
    compact ? 'px-2 py-0.5 text-[11px] leading-4' : 'px-2.5 py-0.5 text-xs leading-5'
  } ${style.container}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title || `Priority: ${safePriority} (click to change)`}
        aria-label={ariaLabel || `Change priority, currently ${safePriority}`}
        className={`${baseClass} hover:ring-2 hover:ring-primary/20 cursor-pointer`}
      >
        <Icon name={style.icon} className={compact ? 'text-[13px]' : 'text-[15px]'} />
        <span>{safePriority}</span>
      </button>
    );
  }

  return (
    <span className={baseClass} title={title || `${safePriority} priority`}>
      <Icon name={style.icon} className={compact ? 'text-[13px]' : 'text-[15px]'} />
      <span>{safePriority}</span>
    </span>
  );
};

interface PrioritySelectorProps {
  value: TaskPriority;
  onChange: (next: TaskPriority) => void;
  ariaLabel?: string;
  compact?: boolean;
}

export const PrioritySelector: React.FC<PrioritySelectorProps> = ({
  value,
  onChange,
  ariaLabel = 'Select priority level',
  compact = false,
}) => {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/80 border border-outline/80 shrink-0"
    >
      {PRIORITY_LEVELS.map((level) => {
        const active = value === level;
        const style = BADGE_STYLES[level];
        return (
          <button
            key={level}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(level)}
            className={`inline-flex items-center gap-1 rounded-md border font-label whitespace-nowrap transition-colors ${
              compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1 text-label-sm'
            } ${
              active
                ? `${style.activeSegment} font-semibold`
                : 'border-transparent text-on-surface-variant hover:text-on-surface hover:bg-slate-50'
            }`}
          >
            <Icon
              name={style.icon}
              className={`${compact ? 'text-[14px]' : 'text-[15px]'} ${active ? style.dotColor : ''}`}
            />
            <span>{level}</span>
          </button>
        );
      })}
    </div>
  );
};

'use client';

interface Action {
  label: string;
  value: string;
  disabled?: boolean;
}

interface ActionButtonsProps {
  actions: Action[];
  onAction: (value: string) => void;
  disabled: boolean;
}

export default function ActionButtons({ actions, onAction, disabled }: ActionButtonsProps) {
  if (actions.length === 0) return null;

  return (
    <div
      className="action-buttons flex flex-wrap gap-2 px-4 py-2"
      aria-label="Quick actions"
    >
      {actions.map((action) => {
        const isDisabled = disabled || action.disabled;
        return (
          <button
            key={action.value}
            onClick={() => !isDisabled && onAction(action.value)}
            disabled={isDisabled}
            aria-disabled={isDisabled}
            className={[
              'px-3 py-1.5 text-xs font-mono tracking-widest uppercase',
              'border rounded-sm transition-all duration-150',
              'focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500',
              isDisabled
                ? 'border-stone-700 text-stone-600 bg-stone-900/40 cursor-not-allowed'
                : 'border-amber-700/60 text-amber-300 bg-stone-900/60 hover:bg-amber-900/30 hover:border-amber-500 hover:text-amber-200 active:scale-95 cursor-pointer',
            ].join(' ')}
          >
            {action.label}
          </button>
        );
      })}
    </div>
  );
}

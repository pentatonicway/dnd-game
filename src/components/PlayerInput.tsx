'use client';

import { useState, type KeyboardEvent } from 'react';

interface PlayerInputProps {
  onSubmit: (text: string) => void;
  disabled: boolean;
  placeholder?: string;
}

export default function PlayerInput({
  onSubmit,
  disabled,
  placeholder = 'What do you do?',
}: PlayerInputProps) {
  const [value, setValue] = useState('');

  function handleSubmit() {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSubmit(trimmed);
    setValue('');
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  return (
    <div className="player-input flex gap-2 px-4 py-3 border-t border-stone-700/50 bg-stone-900/80">
      <input
        type="text"
        value={disabled ? '' : value}
        onChange={(e) => !disabled && setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={disabled ? '…' : placeholder}
        aria-label="Player input"
        className={[
          'flex-1 bg-stone-800/60 border rounded-sm px-3 py-2',
          'text-sm text-stone-100 placeholder-stone-600',
          'focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-600/60',
          'transition-colors duration-150',
          disabled
            ? 'border-stone-700 opacity-50 cursor-not-allowed'
            : 'border-stone-600/60 hover:border-stone-500',
        ].join(' ')}
      />
      <button
        onClick={handleSubmit}
        disabled={disabled || !value.trim()}
        aria-label="Submit action"
        className={[
          'px-4 py-2 text-xs font-mono tracking-widest uppercase rounded-sm',
          'border transition-all duration-150',
          'focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500',
          disabled || !value.trim()
            ? 'border-stone-700 text-stone-600 bg-stone-900/40 cursor-not-allowed'
            : 'border-amber-700/60 text-amber-300 bg-stone-900 hover:bg-amber-900/30 hover:border-amber-500 active:scale-95 cursor-pointer',
        ].join(' ')}
      >
        Act
      </button>
    </div>
  );
}

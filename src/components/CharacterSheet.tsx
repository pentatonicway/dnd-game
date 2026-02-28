'use client';

import { useState } from 'react';
import type { Character, TownState } from '@/types';
import { clearSavedCharacter } from '@/lib/session';
import InventoryPanel from '@/components/InventoryPanel';

interface CharacterSheetProps {
  character: Character | null;
  town: TownState | null;
}

const CLASS_ICONS: Record<string, string> = {
  fighter: '⚔',
  wizard:  '✦',
  rogue:   '◆',
  cleric:  '✙',
};

const INFESTATION_LABELS = ['', 'Quiet', 'Uneasy', 'Dangerous', 'Dire', 'Siege'];
const INFESTATION_COLORS = [
  '',
  'text-emerald-400',
  'text-yellow-400',
  'text-orange-400',
  'text-red-400',
  'text-red-500',
];

function HPBar({ current, max }: { current: number; max: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  const color =
    pct > 60 ? 'bg-emerald-600' :
    pct > 30 ? 'bg-yellow-500' :
               'bg-red-600';

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-stone-400 uppercase tracking-wider font-mono">HP</span>
        <span className="text-stone-200 font-mono">{current} / {max}</span>
      </div>
      <div className="h-2 bg-stone-800 rounded-full overflow-hidden border border-stone-700/50">
        <div
          className={`h-full transition-all duration-500 rounded-full ${color}`}
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={current}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-label={`HP: ${current} of ${max}`}
        />
      </div>
    </div>
  );
}

function SpellSlots({
  current,
  max,
}: {
  current: Record<string, number>;
  max: Record<string, number>;
}) {
  const levels = Object.keys(max).sort();
  if (levels.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-stone-400 uppercase tracking-wider font-mono text-xs">Spell Slots</p>
      {levels.map((lvl) => {
        const total = max[lvl] ?? 0;
        const used  = total - (current[lvl] ?? 0);
        return (
          <div key={lvl} className="flex items-center gap-2">
            <span className="text-stone-500 font-mono text-xs w-4">L{lvl}</span>
            <div className="flex gap-1">
              {Array.from({ length: total }).map((_, i) => (
                <div
                  key={i}
                  className={[
                    'w-3 h-3 rounded-full border',
                    i < used
                      ? 'bg-stone-800 border-stone-600'
                      : 'bg-amber-500/80 border-amber-400',
                  ].join(' ')}
                  aria-label={i < used ? 'spent slot' : 'available slot'}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function InfestationMeter({ level }: { level: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between items-center">
        <p className="text-stone-400 uppercase tracking-wider font-mono text-xs">Infestation</p>
        <span className={`text-xs font-mono ${INFESTATION_COLORS[level] ?? 'text-stone-400'}`}>
          {INFESTATION_LABELS[level] ?? '?'}
        </span>
      </div>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={[
              'flex-1 h-2 rounded-full border transition-colors duration-300',
              i <= level
                ? i <= 2
                  ? 'bg-emerald-600 border-emerald-500'
                  : i <= 3
                    ? 'bg-yellow-500 border-yellow-400'
                    : 'bg-red-600 border-red-500'
                : 'bg-stone-800 border-stone-700',
            ].join(' ')}
            aria-label={`Infestation level ${i}`}
          />
        ))}
      </div>
    </div>
  );
}

export default function CharacterSheet({ character, town }: CharacterSheetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmNewGame, setConfirmNewGame] = useState(false);

  const icon  = character ? (CLASS_ICONS[character.class] ?? '?') : '?';
  const title = character
    ? `${icon} ${character.class.charAt(0).toUpperCase() + character.class.slice(1)}`
    : 'No character';

  const xpBar = character
    ? { current: character.xp, next: [0, 300, 900, 2700, 6500][character.level] ?? null }
    : null;

  return (
    <>
      {/* Mobile toggle */}
      <div className="md:hidden">
        <button
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          aria-controls="character-sheet-panel"
          className="w-full flex items-center justify-between px-4 py-2 bg-stone-800/80 border-b border-stone-700/50 text-amber-300/80 text-xs font-mono uppercase tracking-widest"
        >
          <span>{title}{character ? ` · Lv ${character.level}` : ''}</span>
          <span className="text-stone-500 text-base">{isOpen ? '▲' : '▼'}</span>
        </button>
      </div>

      {/* Panel — hidden on mobile unless open, always shown md+ */}
      <div
        id="character-sheet-panel"
        aria-label="Character sheet"
        className={[
          'md:block bg-stone-900/95 border-l border-stone-700/50',
          'overflow-y-auto',
          // Mobile: drawer below toggle
          isOpen ? 'block' : 'hidden',
          // Desktop: fixed right panel
          'md:w-64 md:min-h-full',
        ].join(' ')}
      >
        <div className="p-4 space-y-5">
          {/* Header */}
          <div className="hidden md:block">
            <h2 className="text-amber-300/90 font-serif text-lg tracking-wide capitalize">
              {character ? `${icon} ${character.class}` : 'No character'}
            </h2>
            {character && (
              <p className="text-stone-500 text-xs font-mono tracking-wider mt-0.5">
                Level {character.level} · {character.xp} XP
              </p>
            )}
          </div>

          {!character && (
            <p className="text-stone-600 italic text-sm">No character loaded.</p>
          )}

          {character && (
            <>
              {/* HP bar */}
              <HPBar current={character.hp_current} max={character.hp_max} />

              {/* XP progress */}
              {xpBar && xpBar.next !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-stone-400 uppercase tracking-wider font-mono">XP</span>
                    <span className="text-stone-400 font-mono">{xpBar.current} / {xpBar.next}</span>
                  </div>
                  <div className="h-1.5 bg-stone-800 rounded-full overflow-hidden border border-stone-700/50">
                    <div
                      className="h-full bg-amber-600/70 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, (xpBar.current / xpBar.next) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {xpBar?.next === null && (
                <p className="text-amber-500/70 text-xs font-mono uppercase tracking-wider">Max Level</p>
              )}

              {/* Spell slots */}
              <SpellSlots current={character.spell_slots_current} max={character.spell_slots_max} />

              {/* Inventory — full panel */}
              <InventoryPanel inventory={character.inventory} />
            </>
          )}

          {/* Infestation meter */}
          {town && <InfestationMeter level={town.infestation_level} />}

          {town && (
            <p className="text-stone-600 font-mono text-xs">
              Day {town.days_passed}
            </p>
          )}

          {/* New Game button — subtle, at bottom of panel */}
          <div className="pt-4 mt-auto border-t border-stone-800/60">
            <button
              onClick={() => setConfirmNewGame(true)}
              aria-label="Start a new game"
              className="text-stone-700 hover:text-stone-500 font-mono text-xs uppercase tracking-widest transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-600"
            >
              New Game
            </button>
          </div>
        </div>
      </div>

      {/* New Game confirmation modal */}
      {confirmNewGame && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm new game"
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 backdrop-blur-sm"
        >
          <div className="bg-stone-900 border border-stone-700/60 rounded-sm p-6 max-w-sm w-full mx-4 space-y-4 shadow-2xl">
            <h2 className="text-amber-300/90 font-serif text-lg tracking-wide">Start a New Game?</h2>
            <p className="text-stone-400 text-sm leading-relaxed">
              Your current progress will be lost. Oak Hollow will remember nothing of your deeds.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmNewGame(false)}
                aria-label="Cancel new game"
                className="px-4 py-2 text-xs font-mono tracking-widest uppercase border border-stone-600 text-stone-400 hover:border-stone-400 hover:text-stone-200 rounded-sm transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  clearSavedCharacter();
                  window.location.reload();
                }}
                aria-label="Confirm new game"
                className="px-4 py-2 text-xs font-mono tracking-widest uppercase border border-red-800/60 text-red-400 hover:bg-red-950/40 hover:border-red-600 rounded-sm transition-colors cursor-pointer"
              >
                Start Over
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

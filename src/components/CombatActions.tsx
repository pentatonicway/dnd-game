'use client';

import { useState } from 'react';
import type { Character } from '@/types';
import type { SpellDefinition } from '@/engine/spells';

interface CombatActionsProps {
  character: Character;
  availableSpells: SpellDefinition[];
  onAction: (actionType: string, spellKey?: string) => void;
  disabled: boolean;
  hasPotions: boolean;
}

const BASE_BTN = [
  'px-3 py-1.5 text-xs font-mono tracking-widest uppercase rounded-sm border',
  'transition-all duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500',
].join(' ');

const ACTIVE_BTN = `${BASE_BTN} border-amber-700/60 text-amber-300 bg-stone-900/60 hover:bg-amber-900/30 hover:border-amber-500 active:scale-95 cursor-pointer`;
const DISABLED_BTN = `${BASE_BTN} border-stone-700 text-stone-600 bg-stone-900/40 cursor-not-allowed opacity-60`;
const DANGER_BTN = `${BASE_BTN} border-red-800/60 text-red-400 bg-stone-900/60 hover:bg-red-950/40 hover:border-red-600 active:scale-95 cursor-pointer`;

export default function CombatActions({
  character,
  availableSpells,
  onAction,
  disabled,
  hasPotions,
}: CombatActionsProps) {
  const [spellMenuOpen, setSpellMenuOpen] = useState(false);

  const hasSpells = availableSpells.length > 0;

  function handleAttack() {
    if (disabled) return;
    setSpellMenuOpen(false);
    onAction('attack');
  }

  function handlePotion() {
    if (disabled || !hasPotions) return;
    setSpellMenuOpen(false);
    onAction('potion');
  }

  function handleFlee() {
    if (disabled) return;
    setSpellMenuOpen(false);
    onAction('flee');
  }

  function handleSpellSelect(spellKey: string, spell: SpellDefinition) {
    if (disabled) return;
    const slotAvailable = (character.spell_slots_current[String(spell.level)] ?? 0) > 0;
    if (!slotAvailable) return;
    setSpellMenuOpen(false);
    onAction('spell', spellKey);
  }

  function toggleSpellMenu() {
    if (disabled || !hasSpells) return;
    setSpellMenuOpen(v => !v);
  }

  return (
    <div className="combat-actions relative px-4 py-2 border-t border-stone-700/50 bg-stone-900/80">
      {/* Spell picker dropdown */}
      {spellMenuOpen && (
        <div
          className="absolute bottom-full left-4 mb-1 z-20 bg-stone-900 border border-stone-700/60 rounded-sm shadow-xl min-w-[220px]"
          role="listbox"
          aria-label="Choose a spell"
        >
          <div className="px-3 py-1.5 border-b border-stone-800 text-stone-500 font-mono text-xs uppercase tracking-widest">
            Choose Spell
          </div>
          {availableSpells.map((spell) => {
            const slotKey = String(spell.level);
            const slotsLeft = character.spell_slots_current[slotKey] ?? 0;
            const spellKey  = Object.entries(
              // find the key by matching name — needed because we only have SpellDefinition here
              // The caller passes the full SPELLS record entries via availableSpells
              {} as Record<string, SpellDefinition>
            ).find(([, s]) => s.name === spell.name)?.[0] ?? spell.name.toLowerCase().replace(/\s+/g, '_');
            const canCast = slotsLeft > 0;

            return (
              <button
                key={spell.name}
                role="option"
                aria-selected={false}
                aria-disabled={!canCast}
                onClick={() => handleSpellSelect(spellKey, spell)}
                className={[
                  'w-full flex items-center justify-between px-3 py-2 text-left',
                  'transition-colors border-b border-stone-800/50 last:border-0',
                  canCast
                    ? 'text-amber-200/80 hover:bg-stone-800/60 cursor-pointer'
                    : 'text-stone-600 cursor-not-allowed',
                ].join(' ')}
              >
                <span className="font-serif text-sm">{spell.name}</span>
                <span className="font-mono text-xs ml-2 shrink-0">
                  L{spell.level} · {slotsLeft} left
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main action row */}
      <div
        className="flex flex-wrap gap-2"
        role="toolbar"
        aria-label="Combat actions"
      >
        {/* Attack — always available */}
        <button
          onClick={handleAttack}
          disabled={disabled}
          aria-label="Attack"
          className={disabled ? DISABLED_BTN : ACTIVE_BTN}
        >
          ⚔ Attack
        </button>

        {/* Cast Spell */}
        <button
          onClick={toggleSpellMenu}
          disabled={disabled || !hasSpells}
          aria-label="Cast Spell"
          aria-haspopup="listbox"
          aria-expanded={spellMenuOpen}
          className={[
            disabled || !hasSpells ? DISABLED_BTN : ACTIVE_BTN,
            spellMenuOpen ? 'ring-1 ring-amber-600/50' : '',
          ].join(' ')}
        >
          ✦ Cast Spell
        </button>

        {/* Use Potion */}
        <button
          onClick={handlePotion}
          disabled={disabled || !hasPotions}
          aria-label={hasPotions ? 'Use Healing Potion' : 'No potions remaining'}
          title={hasPotions ? undefined : 'No potions'}
          className={disabled || !hasPotions ? DISABLED_BTN : ACTIVE_BTN}
        >
          ⊕ Use Potion
        </button>

        {/* Flee */}
        <button
          onClick={handleFlee}
          disabled={disabled}
          aria-label="Flee combat"
          className={disabled ? DISABLED_BTN : DANGER_BTN}
        >
          ↩ Flee
        </button>
      </div>
    </div>
  );
}

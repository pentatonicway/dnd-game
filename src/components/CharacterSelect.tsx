'use client';

import { useState } from 'react';
import type { Character, TownState } from '@/types';
import { createCharacter, ApiClientError, type CharacterClass } from '@/lib/client';

// ---------------------------------------------------------------------------
// Class card data
// ---------------------------------------------------------------------------

interface ClassCard {
  value: CharacterClass;
  name: string;
  subtitle: string;
  description: string;
  icon: string;
  traits: string[];
  accentColor: string;
}

const CLASS_CARDS: ClassCard[] = [
  {
    value:       'fighter',
    name:        'Fighter',
    subtitle:    'The Warrior',
    description: 'Tough, reliable, hits hard. Great for beginners.',
    icon:        '⚔',
    traits:      ['High HP', 'Extra Attack', 'Second Wind'],
    accentColor: 'border-red-900/50 hover:border-red-700/70 hover:shadow-red-950/40',
  },
  {
    value:       'wizard',
    name:        'Wizard',
    subtitle:    'The Arcane',
    description: 'Fragile but devastating. A glass cannon.',
    icon:        '✦',
    traits:      ['Fireball', 'Magic Missile', 'Misty Step'],
    accentColor: 'border-blue-900/50 hover:border-blue-700/70 hover:shadow-blue-950/40',
  },
  {
    value:       'rogue',
    name:        'Rogue',
    subtitle:    'The Shadow',
    description: 'Sneaky and precise. High single-target damage.',
    icon:        '◆',
    traits:      ['Sneak Attack', 'Cunning Action', 'High Mobility'],
    accentColor: 'border-purple-900/50 hover:border-purple-700/70 hover:shadow-purple-950/40',
  },
  {
    value:       'cleric',
    name:        'Cleric',
    subtitle:    'The Devoted',
    description: 'Heals and smites. Versatile support fighter.',
    icon:        '✙',
    traits:      ['Cure Wounds', 'Turn Undead', 'Guiding Bolt'],
    accentColor: 'border-emerald-900/50 hover:border-emerald-700/70 hover:shadow-emerald-950/40',
  },
];

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface CharacterSelectProps {
  onCharacterCreated: (character: Character, town: TownState) => void;
}

// ---------------------------------------------------------------------------
// Internal sub-components
// ---------------------------------------------------------------------------

function Spinner() {
  return (
    <svg
      className="animate-spin h-5 w-5 text-amber-400"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

/**
 * Character selection screen.
 *
 * State machine:
 *  'grid'         — 4 class cards visible
 *  'confirm'      — confirmation prompt for selected class
 *  'loading'      — API call in progress (card locked)
 *  'error'        — API call failed; inline error + retry
 */
export default function CharacterSelect({ onCharacterCreated }: CharacterSelectProps) {
  const [stage,    setStage]    = useState<'grid' | 'confirm' | 'loading' | 'error'>('grid');
  const [selected, setSelected] = useState<ClassCard | null>(null);
  const [error,    setError]    = useState<string | null>(null);

  // -- Handlers ------------------------------------------------------------

  function handleCardClick(card: ClassCard) {
    setSelected(card);
    setError(null);
    setStage('confirm');
  }

  function handleGoBack() {
    setSelected(null);
    setError(null);
    setStage('grid');
  }

  async function handleConfirm() {
    if (!selected) return;

    setStage('loading');
    setError(null);

    try {
      const { character, town } = await createCharacter(selected.value);
      onCharacterCreated(character, town);
      // Note: we don't reset stage here — the parent will unmount this component
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Something went wrong. Please try again.';
      setError(message);
      setStage('error');
    }
  }

  // -- Render: loading overlay ---------------------------------------------

  const isLocked = stage === 'loading';

  // -- Render: confirmation ------------------------------------------------

  if (stage === 'confirm' || stage === 'loading' || stage === 'error') {
    const card = selected!;
    return (
      <div className="min-h-screen bg-stone-950 flex flex-col items-center justify-center p-6">
        {/* Site header */}
        <div className="text-center mb-10">
          <h1 className="font-serif text-3xl text-amber-300/80 tracking-widest mb-1">Oak Hollow</h1>
          <div className="w-24 h-px bg-gradient-to-r from-transparent via-amber-700/40 to-transparent mx-auto" />
        </div>

        {/* Confirmation card */}
        <div
          className="w-full max-w-sm border border-stone-700/60 bg-stone-900/80 rounded-sm p-8 text-center space-y-6"
          role="dialog"
          aria-label={`Confirm ${card.name} selection`}
          aria-modal="true"
        >
          <div className="space-y-2">
            <div className="text-4xl" aria-hidden="true">{card.icon}</div>
            <h2 className="font-serif text-2xl text-amber-200/90 tracking-wide">{card.name}</h2>
            <p className="text-stone-400 text-sm font-serif italic">{card.subtitle}</p>
          </div>

          <p className="text-stone-300 text-sm leading-relaxed">
            Are you sure you want to be a{' '}
            <span className="text-amber-300 font-semibold">{card.name}</span>?
          </p>

          <div className="flex flex-wrap gap-2 justify-center">
            {card.traits.map((t) => (
              <span
                key={t}
                className="text-xs font-mono text-stone-400 bg-stone-800/80 border border-stone-700/40 px-2 py-0.5 rounded-sm"
              >
                {t}
              </span>
            ))}
          </div>

          {/* Error message */}
          {stage === 'error' && error && (
            <p
              role="alert"
              className="text-red-400 text-sm font-mono bg-red-950/30 border border-red-900/40 rounded-sm px-3 py-2"
            >
              {error}
            </p>
          )}

          {/* Buttons */}
          <div className="flex gap-3 justify-center">
            <button
              onClick={handleGoBack}
              disabled={isLocked}
              aria-label="Go back to class selection"
              className={[
                'px-4 py-2 text-xs font-mono tracking-widest uppercase rounded-sm border transition-all',
                'focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-600',
                isLocked
                  ? 'border-stone-800 text-stone-600 cursor-not-allowed opacity-50'
                  : 'border-stone-600 text-stone-400 hover:border-stone-400 hover:text-stone-200 cursor-pointer',
              ].join(' ')}
            >
              Go Back
            </button>

            <button
              onClick={handleConfirm}
              disabled={isLocked}
              aria-label={`Confirm ${card.name}`}
              aria-busy={isLocked}
              className={[
                'flex items-center gap-2 px-4 py-2 text-xs font-mono tracking-widest uppercase rounded-sm border transition-all',
                'focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500',
                isLocked
                  ? 'border-amber-800/50 text-amber-500/50 bg-amber-950/20 cursor-not-allowed'
                  : 'border-amber-700/60 text-amber-300 bg-stone-900 hover:bg-amber-900/30 hover:border-amber-500 cursor-pointer active:scale-95',
              ].join(' ')}
            >
              {isLocked ? (
                <>
                  <Spinner />
                  <span>Creating…</span>
                </>
              ) : stage === 'error' ? (
                'Retry'
              ) : (
                'Confirm'
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -- Render: grid --------------------------------------------------------

  return (
    <div className="min-h-screen bg-stone-950 flex flex-col items-center justify-center p-6">
      {/* Header */}
      <div className="text-center mb-12">
        <h1 className="font-serif text-4xl md:text-5xl text-amber-300/90 tracking-widest mb-2">
          Oak Hollow
        </h1>
        <p className="text-stone-500 text-sm font-mono uppercase tracking-[0.3em]">
          Solo Chronicle · Choose Your Path
        </p>
        <div className="mt-4 w-32 h-px bg-gradient-to-r from-transparent via-amber-700/50 to-transparent mx-auto" />
      </div>

      {/* Class grid — 1 col mobile, 2 col sm, 4 col md */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full max-w-4xl">
        {CLASS_CARDS.map((card) => (
          <button
            key={card.value}
            onClick={() => handleCardClick(card)}
            aria-label={`Choose ${card.name}`}
            className={[
              'group flex flex-col items-center gap-3 p-6 text-center',
              'border rounded-sm bg-stone-900/60 transition-all duration-200',
              'hover:bg-stone-800/70 hover:shadow-xl hover:-translate-y-0.5',
              'focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500',
              'cursor-pointer active:scale-95',
              card.accentColor,
            ].join(' ')}
          >
            <span
              className="text-4xl text-amber-500/70 group-hover:text-amber-400 transition-colors"
              aria-hidden="true"
            >
              {card.icon}
            </span>

            <div className="space-y-0.5">
              <p className="font-serif text-lg text-amber-200/90 tracking-wide">{card.name}</p>
              <p className="font-mono text-xs text-stone-500 uppercase tracking-widest">
                {card.subtitle}
              </p>
            </div>

            <p className="text-stone-400 text-xs leading-relaxed font-serif italic">
              {card.description}
            </p>

            <div className="flex flex-wrap gap-1 justify-center mt-auto pt-2 border-t border-stone-800/60 w-full">
              {card.traits.map((t) => (
                <span
                  key={t}
                  className="text-xs font-mono text-stone-500 group-hover:text-stone-400 transition-colors"
                >
                  {t}
                </span>
              ))}
            </div>
          </button>
        ))}
      </div>

      <p className="mt-8 text-stone-700 text-xs font-mono">
        Your character persists between sessions.
      </p>
    </div>
  );
}

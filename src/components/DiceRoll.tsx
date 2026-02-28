'use client';

import { useState, useEffect, useRef } from 'react';

interface DiceRollProps {
  finalRoll: number;
  sides: number;
  visible: boolean;
}

const ANIMATION_MS = 1200;
const TICK_MS      = 80;

export default function DiceRoll({ finalRoll, sides, visible }: DiceRollProps) {
  const [displayed, setDisplayed] = useState(finalRoll);
  const [settled,   setSettled]   = useState(false);
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) return;

    setSettled(false);
    setDisplayed(Math.floor(Math.random() * sides) + 1);

    // Cycle random numbers
    timerRef.current = setInterval(() => {
      setDisplayed(Math.floor(Math.random() * sides) + 1);
    }, TICK_MS);

    // Settle on the real result
    timeoutRef.current = setTimeout(() => {
      if (timerRef.current) clearInterval(timerRef.current);
      setDisplayed(finalRoll);
      setSettled(true);
    }, ANIMATION_MS);

    return () => {
      if (timerRef.current)  clearInterval(timerRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [finalRoll, sides, visible]);

  if (!visible) return null;

  const isCritHit  = sides === 20 && finalRoll === 20 && settled;
  const isCritFail = sides === 20 && finalRoll === 1  && settled;

  const glowClass = isCritHit
    ? 'shadow-[0_0_12px_rgba(251,191,36,0.8)] border-amber-400 text-amber-300'
    : isCritFail
      ? 'shadow-[0_0_12px_rgba(239,68,68,0.8)]  border-red-500   text-red-300'
      : 'border-stone-600 text-stone-300';

  return (
    <span
      data-testid="dice-roll"
      aria-label={`d${sides} roll: ${displayed}`}
      className={[
        'inline-flex items-center justify-center',
        'w-8 h-8 font-mono font-bold text-sm rounded-sm border',
        'transition-all duration-300 bg-stone-900',
        glowClass,
      ].join(' ')}
    >
      {displayed}
    </span>
  );
}

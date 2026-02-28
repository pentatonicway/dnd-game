'use client';

interface CombatHUDProps {
  playerName: string;
  playerHP: number;
  playerMaxHP: number;
  enemyName: string;
  enemyHP: number;
  enemyMaxHP: number;
  round: number;
  isPlayerTurn: boolean;
}

function hpColor(current: number, max: number): string {
  const pct = max > 0 ? current / max : 0;
  if (pct > 0.5)  return 'bg-emerald-600';
  if (pct > 0.25) return 'bg-yellow-500';
  return 'bg-red-600';
}

function HPBar({
  name,
  hp,
  maxHP,
  isActive,
  align,
}: {
  name: string;
  hp: number;
  maxHP: number;
  isActive: boolean;
  align: 'left' | 'right';
}) {
  const pct    = maxHP > 0 ? Math.max(0, Math.min(100, (hp / maxHP) * 100)) : 0;
  const color  = hpColor(hp, maxHP);
  const isRight = align === 'right';

  return (
    <div className={`flex flex-col gap-1 flex-1 ${isRight ? 'items-end' : 'items-start'}`}>
      {/* Name + turn indicator */}
      <div className={`flex items-center gap-1.5 ${isRight ? 'flex-row-reverse' : ''}`}>
        {isActive && (
          <span
            className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"
            aria-label="Active turn"
          />
        )}
        <span className="text-xs font-mono uppercase tracking-widest text-stone-300 truncate max-w-[100px]">
          {name}
        </span>
      </div>

      {/* HP numbers */}
      <span
        className="text-xs font-mono text-stone-400"
        aria-label={`${name} HP: ${hp} of ${maxHP}`}
      >
        {hp} / {maxHP}
      </span>

      {/* Bar */}
      <div
        className={`w-full h-2 bg-stone-800 rounded-full overflow-hidden border border-stone-700/40 ${isRight ? 'scale-x-[-1]' : ''}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={hp}
          aria-valuemin={0}
          aria-valuemax={maxHP}
          aria-label={`${name} health`}
        />
      </div>
    </div>
  );
}

export default function CombatHUD({
  playerName,
  playerHP,
  playerMaxHP,
  enemyName,
  enemyHP,
  enemyMaxHP,
  round,
  isPlayerTurn,
}: CombatHUDProps) {
  return (
    <div
      className="combat-hud flex items-center gap-4 px-4 py-2.5 bg-stone-900/95 border-b border-red-900/40"
      role="region"
      aria-label="Combat status"
      data-testid="combat-hud"
    >
      {/* Player HP bar */}
      <HPBar
        name={playerName}
        hp={playerHP}
        maxHP={playerMaxHP}
        isActive={isPlayerTurn}
        align="left"
      />

      {/* Round indicator */}
      <div className="flex flex-col items-center gap-0.5 shrink-0">
        <span className="text-red-500/70 text-base" aria-hidden="true">⚔</span>
        <span className="text-stone-500 font-mono text-xs" aria-label={`Round ${round}`}>
          R{round}
        </span>
      </div>

      {/* Enemy HP bar */}
      <HPBar
        name={enemyName}
        hp={enemyHP}
        maxHP={enemyMaxHP}
        isActive={!isPlayerTurn}
        align="right"
      />
    </div>
  );
}

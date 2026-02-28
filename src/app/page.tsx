'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { Character, TownState, GameMessage, CombatState } from '@/types';
import type { EnemyDefinition } from '@/engine/enemies';
import type { SpellDefinition } from '@/engine/spells';
import { getAvailableSpells } from '@/engine/spells';
import { getInfestationDescription } from '@/engine';
import { getFeaturesAtLevel } from '@/engine';
import { getNarration, updateCharacter } from '@/lib/client';
import { handleTownAction, TOWN_HUB_ACTIONS, type ActionButton } from '@/lib/gameLoop';
import { buildCombatMessage, buildCombatStartMessage } from '@/lib/combatMessages';
import {
  getSavedCharacterId,
  saveCharacterId,
  loadGameState,
  persistMessages,
  buildSessionResumeMessages,
} from '@/lib/session';
import ChatWindow      from '@/components/ChatWindow';
import ActionButtons   from '@/components/ActionButtons';
import PlayerInput     from '@/components/PlayerInput';
import CharacterSheet  from '@/components/CharacterSheet';
import CharacterSelect from '@/components/CharacterSelect';
import CombatHUD       from '@/components/CombatHUD';
import CombatActions   from '@/components/CombatActions';
import DiceRoll        from '@/components/DiceRoll';

// ---------------------------------------------------------------------------
// Types / Constants
// ---------------------------------------------------------------------------

type GamePhase = 'loading' | 'character_select' | 'playing';

const PERSIST_DEBOUNCE_MS = 2000;

const INITIAL_ACTIONS: ActionButton[] = [
  { label: 'Explore Town',       value: 'explore_town'  },
  { label: 'Visit Tavern',       value: 'visit_tavern'  },
  { label: 'Check Notice Board', value: 'notice_board'  },
];

interface DiceAnimation {
  id:     string;
  roll:   number;
  sides:  number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function hasPotions(character: Character | null): boolean {
  if (!character) return false;
  return character.inventory.some(
    (item) => item.type === 'consumable' && item.name.toLowerCase().includes('potion')
  );
}

function makeMsg(role: GameMessage['role'], content: string): GameMessage {
  return {
    id:        `${role}_${Date.now()}_${Math.random()}`,
    role,
    content,
    timestamp: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Dice Roll Overlay (shown inline above chat during combat)
// ---------------------------------------------------------------------------

function DiceOverlay({ animation }: { animation: DiceAnimation | null }) {
  if (!animation) return null;
  return (
    <div
      className="absolute inset-x-0 top-0 flex justify-center pt-4 z-30 pointer-events-none"
      aria-live="polite"
      aria-label="Dice animation"
    >
      <DiceRoll finalRoll={animation.roll} sides={animation.sides} visible={true} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Playing Screen
// ---------------------------------------------------------------------------

function PlayingScreen({
  character, town, messages, actions, onAction, onPlayerInput, onCombatAction,
  waiting, combatState, diceAnimation,
}: {
  character: Character | null;
  town: TownState | null;
  messages: GameMessage[];
  actions: ActionButton[];
  onAction: (value: string) => void;
  onPlayerInput: (text: string) => void;
  onCombatAction: (actionType: string, spellKey?: string) => void;
  waiting: boolean;
  combatState: CombatState | null;
  diceAnimation: DiceAnimation | null;
}) {
  const inCombat    = combatState !== null;
  const isPlayerTurn = inCombat ? (combatState.initiative_order?.[0] === 'player') : false;
  const availableSpells: SpellDefinition[] = (
    character?.class === 'wizard' || character?.class === 'cleric'
  ) ? getAvailableSpells(character.class, character.level) : [];

  return (
    <div className="flex h-screen bg-stone-950 overflow-hidden">
      <div className="flex flex-col flex-1 min-w-0 border-r border-stone-800/60 relative">
        {/* Header */}
        <header className="flex items-center gap-3 px-4 py-3 border-b border-stone-800/60 bg-stone-900/80 shrink-0">
          <span className={`text-lg ${inCombat ? 'text-red-500/80' : 'text-amber-500/70'}`} aria-hidden="true">⚔</span>
          <h1 className={`font-serif tracking-widest text-sm uppercase ${inCombat ? 'text-red-400/80' : 'text-amber-300/80'}`}>
            {inCombat ? `Combat — ${combatState.enemy_name}` : 'Oak Hollow'}
          </h1>
          {waiting && (
            <span className="ml-auto text-stone-600 font-mono text-xs animate-pulse tracking-widest" aria-live="polite">
              thinking…
            </span>
          )}
        </header>

        {/* Combat HUD */}
        {inCombat && combatState && (
          <CombatHUD
            playerName={character?.class ?? 'Hero'}
            playerHP={combatState.player_hp}
            playerMaxHP={character?.hp_max ?? combatState.player_hp}
            enemyName={combatState.enemy_name}
            enemyHP={combatState.enemy_hp}
            enemyMaxHP={combatState.enemy_hp_max}
            round={combatState.round}
            isPlayerTurn={isPlayerTurn}
          />
        )}

        {/* Dice animation overlay */}
        <DiceOverlay animation={diceAnimation} />

        <ChatWindow messages={messages} />

        {inCombat ? (
          <CombatActions
            character={character!}
            availableSpells={availableSpells}
            onAction={onCombatAction}
            disabled={waiting}
            hasPotions={hasPotions(character)}
          />
        ) : (
          <>
            <ActionButtons actions={actions} onAction={onAction} disabled={waiting} />
            <PlayerInput onSubmit={onPlayerInput} disabled={waiting} placeholder="What do you do?" />
          </>
        )}
      </div>

      {/* Character sheet — desktop */}
      <div className="hidden md:flex flex-col w-64 shrink-0">
        <CharacterSheet character={character} town={town} />
      </div>
      {/* Character sheet — mobile drawer */}
      <div className="md:hidden absolute top-0 right-0 z-10 w-full">
        <CharacterSheet character={character} town={town} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function HomePage() {
  const [phase,        setPhase]        = useState<GamePhase>('loading');
  const [character,    setCharacter]    = useState<Character | null>(null);
  const [town,         setTown]         = useState<TownState | null>(null);
  const [messages,     setMessages]     = useState<GameMessage[]>([]);
  const [waiting,      setWaiting]      = useState(false);
  const [actions,      setActions]      = useState<ActionButton[]>(TOWN_HUB_ACTIONS);
  const [combatState,  setCombatState]  = useState<CombatState | null>(null);
  const [, setCurrentEnemy]             = useState<EnemyDefinition | null>(null);
  const [diceAnim,     setDiceAnim]     = useState<DiceAnimation | null>(null);
  const [diceQueue,    setDiceQueue]    = useState<DiceAnimation[]>([]);

  const persistedCountRef = useRef(0);
  const persistTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const characterIdRef    = useRef<string | null>(null);
  const prevInfestRef     = useRef<number>(1);

  // ── Helpers ──────────────────────────────────────────────────────────────

  function addMsg(role: GameMessage['role'], content: string) {
    setMessages(prev => [...prev, makeMsg(role, content)]);
  }
  function appendMessages(msgs: GameMessage[]) {
    if (!msgs.length) return;
    setMessages(prev => [...prev, ...msgs]);
  }

  // ── Dice queue processing ─────────────────────────────────────────────

  useEffect(() => {
    if (diceAnim || diceQueue.length === 0) return;
    const [next, ...rest] = diceQueue;
    setDiceAnim(next);
    setDiceQueue(rest);
    const t = setTimeout(() => setDiceAnim(null), 1300);
    return () => clearTimeout(t);
  }, [diceAnim, diceQueue]);

  function enqueueDice(roll: number, sides: number) {
    const anim: DiceAnimation = { id: `${Date.now()}`, roll, sides };
    setDiceQueue(prev => [...prev, anim]);
  }

  // ── Message persistence ───────────────────────────────────────────────

  const flushMessages = useCallback((allMessages: GameMessage[], charId: string) => {
    const unpersisted = allMessages.slice(persistedCountRef.current);
    if (!unpersisted.length) return;
    persistMessages(charId, unpersisted).then(() => {
      persistedCountRef.current = allMessages.length;
    });
  }, []);

  useEffect(() => {
    const charId = characterIdRef.current;
    if (!charId || phase !== 'playing') return;
    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    persistTimerRef.current = setTimeout(() => flushMessages(messages, charId), PERSIST_DEBOUNCE_MS);
    return () => { if (persistTimerRef.current) clearTimeout(persistTimerRef.current); };
  }, [messages, phase, flushMessages]);

  // ── Infestation change narrator ──────────────────────────────────────

  function notifyInfestationChange(oldLevel: number, newLevel: number) {
    if (newLevel === oldLevel) return;
    const dir  = newLevel > oldLevel ? '⬆ Infestation worsens' : '⬇ Infestation improves';
    const desc = getInfestationDescription(newLevel);
    addMsg('system', `${dir}: ${desc}`);
    prevInfestRef.current = newLevel;
  }

  // ── Mount: restore saved session ─────────────────────────────────────

  useEffect(() => {
    const savedId = getSavedCharacterId();
    if (!savedId) { setPhase('character_select'); return; }

    loadGameState(savedId).then(async (state) => {
      if (!state) { setPhase('character_select'); return; }

      const { character: char, town: t, messages: saved } = state;
      characterIdRef.current    = char.id;
      persistedCountRef.current = saved.length;
      prevInfestRef.current     = t.infestation_level;

      const resume = buildSessionResumeMessages();
      setCharacter(char);
      setTown(t);
      setMessages([...saved, ...resume]);
      persistedCountRef.current = saved.length + resume.length;
      setActions(TOWN_HUB_ACTIONS);
      setPhase('playing');

      // Non-blocking session recap
      getNarration('session_recap', {
        character: { class: char.class, level: char.level },
        town:      { infestation_level: t.infestation_level, days_passed: t.days_passed },
      }).then(({ narration }) => addMsg('dm', narration));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Character created ─────────────────────────────────────────────────

  const handleCharacterCreated = useCallback(async (char: Character, t: TownState) => {
    saveCharacterId(char.id);
    characterIdRef.current    = char.id;
    persistedCountRef.current = 0;
    prevInfestRef.current     = t.infestation_level;
    setCharacter(char);
    setTown(t);
    const { narration } = await getNarration('scene_intro', {
      character:   { class: char.class, level: char.level },
      town:        { infestation_level: t.infestation_level, days_passed: t.days_passed },
      recentEvent: 'New adventurer arrives in Oak Hollow',
    });
    setMessages([
      makeMsg('dm', narration),
      makeMsg('system', 'Welcome to Oak Hollow. Use the buttons below to explore.'),
    ]);
    setActions(INITIAL_ACTIONS);
    setPhase('playing');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Start combat ──────────────────────────────────────────────────────

  async function startCombat(enemyKey: string, introNarration: string | undefined, char: Character) {
    if (introNarration) addMsg('dm', introNarration);
    try {
      const res  = await fetch('/api/combat/start', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character_id: char.id, enemy_key: enemyKey }),
      });
      const json = await res.json();
      if (json.success) {
        const cs: CombatState        = json.data.combat;
        const enemy: EnemyDefinition = json.data.enemy;
        appendMessages([buildCombatStartMessage(cs.enemy_name, cs.initiative_order?.[0] === 'player')]);
        setCombatState(cs);
        setCurrentEnemy(enemy);
      } else {
        addMsg('system', `⚔ A ${enemyKey} appears! (combat system coming soon)`);
      }
    } catch {
      addMsg('system', `⚔ A ${enemyKey} blocks your path! (combat system coming soon)`);
    }
  }

  // ── Town action ───────────────────────────────────────────────────────

  const handleAction = useCallback(async (value: string) => {
    if (!character || !town || waiting) return;
    setWaiting(true);
    try {
      const result = await handleTownAction(value, character, town);
      appendMessages(result.messages);
      if (result.updatedTown) {
        notifyInfestationChange(prevInfestRef.current, result.updatedTown.infestation_level);
        setTown(result.updatedTown);
      }
      if (result.triggerCombat) {
        await startCombat(result.triggerCombat.enemy_key, result.triggerCombat.intro_narration, character);
      } else {
        setActions(result.nextActions.length > 0 ? result.nextActions : TOWN_HUB_ACTIONS);
      }
    } catch {
      addMsg('system', 'Something went wrong. Try again.');
      setActions(TOWN_HUB_ACTIONS);
    } finally {
      setWaiting(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character, town, waiting]);

  // ── Combat action ─────────────────────────────────────────────────────

  const handleCombatAction = useCallback(async (actionType: string, spellKey?: string) => {
    if (!character || !combatState || waiting) return;
    setWaiting(true);

    if (actionType === 'flee') {
      addMsg('system', 'You disengage and flee from combat!');
      addMsg('dm', 'You retreat back to Oak Hollow, breathless but alive.');
      setCombatState(null);
      setCurrentEnemy(null);
      setActions(TOWN_HUB_ACTIONS);
      setWaiting(false);
      return;
    }

    try {
      const body: Record<string, unknown> = {
        character_id: character.id,
        action: actionType,
        combat_state: combatState,
      };
      if (spellKey) body.spell_key = spellKey;

      const res  = await fetch('/api/combat/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();

      if (json.success) {
        const {
          combat, character: updChar,
          player_log, enemy_log,
          xp_gained, leveled_up, new_level, features_gained,
          d20_roll, damage_rolls,
        } = json.data;

        // Enqueue dice animation before showing messages
        if (d20_roll > 0) enqueueDice(d20_roll, 20);

        const combatMsgs = buildCombatMessage({
          player_log: player_log ?? '',
          enemy_log:  enemy_log  ?? null,
          combat,
          xp_gained,
          leveled_up,
          new_level,
        });
        appendMessages(combatMsgs);

        // Level-up UX with feature list
        if (leveled_up && features_gained?.length) {
          const featureList = (features_gained as string[]).join(', ');
          addMsg('system', `⭐ New abilities: ${featureList}`);
        }

        setCombatState(combat);
        if (updChar) setCharacter(updChar);

        // ── Combat ended ───────────────────────────────────────────────
        if (combat.status !== 'active') {
          const outcome = combat.status === 'player_won' ? 'victory' : 'defeat';
          const { narration } = await getNarration('combat_end', {
            character:     { class: character.class, level: updChar?.level ?? character.level },
            town:          { infestation_level: town!.infestation_level, days_passed: town!.days_passed },
            enemyName:     combatState.enemy_name,
            combatOutcome: outcome,
          });
          addMsg('dm', narration);

          if (combat.status === 'player_lost') {
            addMsg('system', 'You wake up back in Oak Hollow, battered but alive.');
          }

          if (updChar) {
            await updateCharacter(character.id, {
              hp_current:          updChar.hp_current,
              xp:                  updChar.xp,
              level:               updChar.level,
              hp_max:              updChar.hp_max,
              spell_slots_max:     updChar.spell_slots_max,
              spell_slots_current: updChar.spell_slots_current,
              inventory:           updChar.inventory,
            }).catch(() => {});
          }

          setCombatState(null);
          setCurrentEnemy(null);
          setActions(TOWN_HUB_ACTIONS);
        }
      } else {
        addMsg('system', json.error ?? 'Combat action failed.');
      }
    } catch {
      addMsg('system', 'Combat error. Try again.');
    } finally {
      setWaiting(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character, combatState, town, waiting]);

  // ── Free-text input ───────────────────────────────────────────────────

  const handlePlayerInput = useCallback(async (text: string) => {
    if (!character || !town || waiting || combatState) return;
    setWaiting(true);
    addMsg('player', text);
    try {
      const { narration } = await getNarration('scene_intro', {
        character:    { class: character.class, level: character.level },
        town:         { infestation_level: town.infestation_level, days_passed: town.days_passed },
        recentEvent: text, playerAction: text,
      });
      addMsg('dm', narration);
    } catch {
      addMsg('system', 'The DM ponders silently. Try a different approach.');
    } finally {
      setWaiting(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character, town, waiting, combatState]);

  // ── Render ────────────────────────────────────────────────────────────

  if (phase === 'loading') {
    return (
      <div className="min-h-screen bg-stone-950 flex items-center justify-center">
        <p className="text-stone-600 font-mono text-xs uppercase tracking-[0.3em] animate-pulse">Loading…</p>
      </div>
    );
  }

  if (phase === 'character_select') {
    return <CharacterSelect onCharacterCreated={handleCharacterCreated} />;
  }

  return (
    <PlayingScreen
      character={character}
      town={town}
      messages={messages}
      actions={actions}
      onAction={handleAction}
      onPlayerInput={handlePlayerInput}
      onCombatAction={handleCombatAction}
      waiting={waiting}
      combatState={combatState}
      diceAnimation={diceAnim}
    />
  );
}

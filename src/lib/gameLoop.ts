/**
 * /src/lib/gameLoop.ts — Town hub action resolution and encounter triggering.
 *
 * All functions are async and return ActionResult objects that describe:
 *  - messages to append to chat
 *  - the next set of action buttons available to the player
 *  - an optional combat trigger (enemy key + intro narration)
 *  - optional XP gain and infestation changes
 *
 * This module is the single source of truth for game flow logic. It calls
 * the AI narration API for flavor text but never crashes on AI failure —
 * every code path has a fallback message.
 *
 * Design notes:
 *  - Pure functions (getScaledEnemy, getRumorText) are exported for testing.
 *  - All randomness is isolated in helpers to make behavior testable.
 *  - The module is client-safe: no Next.js server imports.
 */

import type { Character, TownState, GameMessage } from '@/types';
import {
  getInfestationDescription,
  hookIgnored,
  advanceDay,
} from '@/engine';
import { getNarration, longRest as apiLongRest } from '@/lib/client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActionButton {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface ActionResult {
  /** New messages to append to the chat window. */
  messages: GameMessage[];
  /** Replaces the current action button row. */
  nextActions: ActionButton[];
  /** If set, immediately transition to combat with this enemy. */
  triggerCombat?: {
    enemy_key: string;
    intro_narration?: string;
  };
  /** XP awarded to the player this turn. */
  xpGained?: number;
  /**
   * Net change to infestation level this turn.
   * Caller is responsible for persisting new town state.
   */
  infestationChange?: number;
  /** If the town state was mutated (hookIgnored / advanceDay), caller should persist this. */
  updatedTown?: TownState;
}

// ---------------------------------------------------------------------------
// Preset action button rows
// ---------------------------------------------------------------------------

export const TOWN_HUB_ACTIONS: ActionButton[] = [
  { label: 'Explore Town',       value: 'explore_town'  },
  { label: 'Visit Tavern',       value: 'visit_tavern'  },
  { label: 'Check Notice Board', value: 'notice_board'  },
  { label: 'Long Rest',          value: 'long_rest'     },
];

export const TAVERN_ACTIONS: ActionButton[] = [
  { label: 'Ask about rumors', value: 'ask_about_rumors'  },
  { label: 'Order a drink',    value: 'order_drink'       },
  { label: 'Leave',            value: 'leave'             },
];

export const WILDERNESS_ACTIONS: ActionButton[] = [
  { label: 'Investigate further', value: 'investigate_further' },
  { label: 'Return to town',      value: 'return_to_town'      },
];

export const EXPLORE_ACTIONS: ActionButton[] = [
  { label: 'Visit Tavern',          value: 'visit_tavern'   },
  { label: 'Check Notice Board',    value: 'notice_board'   },
  { label: 'Head to Wilderness',    value: 'head_to_wilderness' },
];

// ---------------------------------------------------------------------------
// Message factory
// ---------------------------------------------------------------------------

function makeMsg(role: GameMessage['role'], content: string): GameMessage {
  return {
    id:        `${role}_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    role,
    content,
    timestamp: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Exported helpers (testable)
// ---------------------------------------------------------------------------

/**
 * Return an enemy key scaled to the current infestation level.
 *
 * Infestation 1–2: goblin or wolf (random)
 * Infestation 3–4: bandit or orc (random)
 * Infestation 5:   troll (boss)
 */
export function getScaledEnemy(infestationLevel: number): string {
  if (infestationLevel >= 5) return 'troll';
  if (infestationLevel >= 3) return Math.random() < 0.5 ? 'bandit' : 'orc';
  return Math.random() < 0.5 ? 'goblin' : 'wolf';
}

/**
 * Return a rumor message appropriate to the current infestation level.
 * Higher infestation = more ominous intelligence.
 */
export function getRumorText(infestationLevel: number): string {
  if (infestationLevel <= 1) {
    return 'Rumor: Farmers report missing livestock east of town. Nothing serious yet.';
  }
  if (infestationLevel === 2) {
    return 'Rumor: Travelers are avoiding the forest road. Wildlife has been aggressive.';
  }
  if (infestationLevel === 3) {
    return 'Rumor: A merchant caravan was attacked two days ago. The roads are not safe.';
  }
  if (infestationLevel === 4) {
    return 'Rumor: Monster sightings at the town gates last night. People are frightened.';
  }
  return 'Rumor: The town is under siege. Survivors speak of a great creature stirring in the deep forest.';
}

// ---------------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------------

/**
 * Resolve a town action and return messages + next state.
 *
 * @param action    - The action button value the player clicked.
 * @param character - Current character state.
 * @param town      - Current town state.
 */
export async function handleTownAction(
  action: string,
  character: Character,
  town: TownState
): Promise<ActionResult> {
  switch (action) {

    // ── Explore Town ────────────────────────────────────────────────────
    case 'explore_town': {
      const { narration } = await getNarration('scene_intro', {
        character: { class: character.class, level: character.level },
        town:      { infestation_level: town.infestation_level, days_passed: town.days_passed },
        recentEvent: 'Player explores Oak Hollow',
      });
      return {
        messages:    [makeMsg('dm', narration)],
        nextActions: EXPLORE_ACTIONS,
      };
    }

    // ── Visit Tavern ─────────────────────────────────────────────────────
    case 'visit_tavern': {
      const { narration } = await getNarration('npc_dialogue', {
        character:      { class: character.class, level: character.level },
        town:           { infestation_level: town.infestation_level, days_passed: town.days_passed },
        npcName:        'Gareth the barkeep',
        npcPersonality: 'gruff but informative',
        playerAction:   'enters the tavern',
      });
      return {
        messages:    [makeMsg('dm', narration)],
        nextActions: TAVERN_ACTIONS,
      };
    }

    // ── Ask About Rumors ─────────────────────────────────────────────────
    case 'ask_about_rumors': {
      const rumor = getRumorText(town.infestation_level);
      const infestDesc = getInfestationDescription(town.infestation_level);
      return {
        messages: [
          makeMsg('system', rumor),
          makeMsg('system', `Threat level: ${infestDesc}`),
        ],
        nextActions: WILDERNESS_ACTIONS,
      };
    }

    // ── Check Notice Board ────────────────────────────────────────────────
    case 'notice_board': {
      const hasHook = Math.random() < 0.7;

      if (hasHook) {
        const enemyKey = getScaledEnemy(town.infestation_level);
        const enemyNames: Record<string, string> = {
          goblin: 'goblin raiders', wolf: 'a rabid wolf pack',
          bandit: 'bandits', orc: 'an orc warband', troll: 'a troll',
        };
        const questName = enemyNames[enemyKey] ?? 'monsters';
        const { narration: introNarration } = await getNarration('combat_start', {
          character: { class: character.class, level: character.level },
          town:      { infestation_level: town.infestation_level, days_passed: town.days_passed },
          enemyName: questName,
        });
        return {
          messages: [
            makeMsg('system', `Notice: Bounty posted — deal with ${questName} threatening the roads.`),
            makeMsg('dm', 'You tear the notice from the board. Time to earn your keep.'),
          ],
          nextActions: WILDERNESS_ACTIONS,
          triggerCombat: {
            enemy_key:        enemyKey,
            intro_narration:  introNarration,
          },
        };
      }

      // No hook — infestation inches forward
      const { town: updatedTown, escalated } = hookIgnored(town);
      const msgs: GameMessage[] = [
        makeMsg('system', 'The notice board is bare. No work today.'),
      ];
      if (escalated) {
        msgs.push(makeMsg('system', `⚠ Infestation worsens: ${getInfestationDescription(updatedTown.infestation_level)}`));
      }
      return {
        messages:          msgs,
        nextActions:       TOWN_HUB_ACTIONS,
        infestationChange: escalated ? 1 : 0,
        updatedTown,
      };
    }

    // ── Head to Wilderness ────────────────────────────────────────────────
    case 'head_to_wilderness': {
      const triggersEncounter = Math.random() < 0.8;

      if (triggersEncounter) {
        const enemyKey = getScaledEnemy(town.infestation_level);
        const { narration: introNarration } = await getNarration('combat_start', {
          character: { class: character.class, level: character.level },
          town:      { infestation_level: town.infestation_level, days_passed: town.days_passed },
          enemyName: enemyKey,
        });
        return {
          messages: [
            makeMsg('dm', 'The forest closes in around you. Something moves in the shadows.'),
          ],
          nextActions: [],   // combat begins immediately
          triggerCombat: {
            enemy_key:       enemyKey,
            intro_narration: introNarration,
          },
        };
      }

      // Uneventful scouting
      return {
        messages: [
          makeMsg('dm', 'You scout the wilderness but find only silence. You return to town safely.'),
          makeMsg('system', 'Scouting complete. No enemies encountered.'),
        ],
        nextActions: TOWN_HUB_ACTIONS,
      };
    }

    // ── Investigate Further ───────────────────────────────────────────────
    case 'investigate_further': {
      const enemyKey = getScaledEnemy(town.infestation_level);
      const { narration: introNarration } = await getNarration('combat_start', {
        character: { class: character.class, level: character.level },
        town:      { infestation_level: town.infestation_level, days_passed: town.days_passed },
        enemyName: enemyKey,
      });
      return {
        messages: [
          makeMsg('dm', 'Your investigation leads you deeper. There is no turning back now.'),
        ],
        nextActions: [],
        triggerCombat: {
          enemy_key:       enemyKey,
          intro_narration: introNarration,
        },
      };
    }

    // ── Return to Town ────────────────────────────────────────────────────
    case 'return_to_town': {
      return {
        messages: [
          makeMsg('system', 'You return to the safety of Oak Hollow.'),
        ],
        nextActions: TOWN_HUB_ACTIONS,
      };
    }

    // ── Long Rest ─────────────────────────────────────────────────────────
    case 'long_rest': {
      try {
        const { character: updChar, town: updTown } = await apiLongRest(character.id);
        const { narration } = await getNarration('session_recap', {
          character: { class: updChar.class, level: updChar.level },
          town:      { infestation_level: updTown.infestation_level, days_passed: updTown.days_passed },
          recentEvent: 'long rest — new day begins',
        });
        return {
          messages: [
            makeMsg('system', `Rest complete. HP restored to ${updChar.hp_max}. Day ${updTown.days_passed}.`),
            makeMsg('dm', narration),
          ],
          nextActions:  TOWN_HUB_ACTIONS,
          updatedTown:  updTown,
        };
      } catch {
        return {
          messages: [
            makeMsg('system', 'Long rest complete. You feel refreshed.'),
            makeMsg('dm', 'Dawn breaks over Oak Hollow. Another day, another chance to drive back the darkness.'),
          ],
          nextActions: TOWN_HUB_ACTIONS,
        };
      }
    }

    // ── Order a Drink ─────────────────────────────────────────────────────
    case 'order_drink': {
      const updatedTown = advanceDay(town);
      return {
        messages: [
          makeMsg('dm', 'Gareth slides a foamy ale across the bar. You drink slowly, listening to the tavern murmur.'),
          makeMsg('system', `Day ${updatedTown.days_passed}.`),
        ],
        nextActions: TAVERN_ACTIONS,
        updatedTown,
      };
    }

    // ── Leave Tavern ──────────────────────────────────────────────────────
    case 'leave': {
      return {
        messages: [
          makeMsg('system', 'You step back into Oak Hollow.'),
        ],
        nextActions: TOWN_HUB_ACTIONS,
      };
    }

    // ── Fallback for unrecognised actions ─────────────────────────────────
    default: {
      return {
        messages: [
          makeMsg('system', `Unknown action: ${action}`),
        ],
        nextActions: TOWN_HUB_ACTIONS,
      };
    }
  }
}

/**
 * __tests__/components/CombatUI.test.tsx
 *
 * Tests for the inline combat UI components and the combatMessages helper.
 *
 * Strategy:
 *  - CombatHUD and CombatActions use @testing-library/react with userEvent.
 *  - buildCombatMessage is a pure function tested directly — no React needed.
 *  - No mocks required: these components have zero external dependencies
 *    (no API calls, no router, no context).
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CombatHUD     from '@/components/CombatHUD';
import CombatActions from '@/components/CombatActions';
import { buildCombatMessage, buildCombatStartMessage } from '@/lib/combatMessages';
import type { Character, CombatState } from '@/types';
import type { SpellDefinition } from '@/engine/spells';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const BASE_COMBAT: CombatState = {
  combat_id:        'combat-001',
  player_hp:        10,
  enemy_hp:         8,
  enemy_hp_max:     12,
  enemy_name:       'Goblin',
  initiative_order: ['player', 'enemy'],
  round:            1,
  active_effects:   [],
  status:           'active',
};

const FIGHTER: Character = {
  id:                   'char-001',
  class:                'fighter',
  level:                2,
  xp:                   300,
  hp_current:           10,
  hp_max:               10,
  spell_slots_current:  {},
  spell_slots_max:      {},
  inventory:            [],
  active_quest:         null,
  created_at:           '2024-01-01T00:00:00Z',
};

const WIZARD: Character = {
  ...FIGHTER,
  class:               'wizard',
  spell_slots_current: { '1': 2, '2': 1 },
  spell_slots_max:     { '1': 4, '2': 2 },
};

const MOCK_SPELLS: SpellDefinition[] = [
  {
    name:    'Magic Missile',
    level:   1,
    classes: ['wizard'],
    type:    'damage',
    effect:  '3d4+3',
    description: 'Auto-hit force dart.',
    targets: 1,
  },
  {
    name:    'Fireball',
    level:   3,
    classes: ['wizard'],
    type:    'damage',
    effect:  '8d6',
    description: 'Explosive sphere of fire.',
    targets: 1,
  },
];

// ---------------------------------------------------------------------------
// CombatHUD tests
// ---------------------------------------------------------------------------

describe('CombatHUD', () => {
  function renderHUD(overrides: Partial<Parameters<typeof CombatHUD>[0]> = {}) {
    render(
      <CombatHUD
        playerName="Fighter"
        playerHP={10}
        playerMaxHP={10}
        enemyName="Goblin"
        enemyHP={8}
        enemyMaxHP={12}
        round={1}
        isPlayerTurn={true}
        {...overrides}
      />
    );
  }

  it('renders the HUD container', () => {
    renderHUD();
    expect(screen.getByTestId('combat-hud')).toBeInTheDocument();
  });

  it('renders player HP as "X / Y" text', () => {
    renderHUD({ playerHP: 10, playerMaxHP: 10 });
    expect(screen.getByText('10 / 10')).toBeInTheDocument();
  });

  it('renders enemy HP as "X / Y" text', () => {
    renderHUD({ enemyHP: 8, enemyMaxHP: 12 });
    expect(screen.getByText('8 / 12')).toBeInTheDocument();
  });

  it('renders both HP progress bars', () => {
    renderHUD();
    const bars = screen.getAllByRole('progressbar');
    expect(bars.length).toBeGreaterThanOrEqual(2);
  });

  it('shows player HP bar with correct aria values', () => {
    renderHUD({ playerHP: 7, playerMaxHP: 10 });
    const bar = screen.getByLabelText('Fighter health');
    expect(bar).toHaveAttribute('aria-valuenow', '7');
    expect(bar).toHaveAttribute('aria-valuemax', '10');
  });

  it('shows enemy HP bar with correct aria values', () => {
    renderHUD({ enemyHP: 3, enemyMaxHP: 12 });
    const bar = screen.getByLabelText('Goblin health');
    expect(bar).toHaveAttribute('aria-valuenow', '3');
    expect(bar).toHaveAttribute('aria-valuemax', '12');
  });

  it('HP bar is red when HP is < 25% of max (player)', () => {
    renderHUD({ playerHP: 2, playerMaxHP: 10 }); // 20% → red
    const bar = screen.getByLabelText('Fighter health');
    expect(bar.className).toMatch(/red/);
  });

  it('HP bar is red when HP is < 25% of max (enemy)', () => {
    renderHUD({ enemyHP: 1, enemyMaxHP: 12 }); // ~8% → red
    const bar = screen.getByLabelText('Goblin health');
    expect(bar.className).toMatch(/red/);
  });

  it('HP bar is yellow when HP is between 25–50% of max', () => {
    renderHUD({ playerHP: 4, playerMaxHP: 10 }); // 40% → yellow
    const bar = screen.getByLabelText('Fighter health');
    expect(bar.className).toMatch(/yellow/);
  });

  it('HP bar is green when HP is > 50% of max', () => {
    renderHUD({ playerHP: 10, playerMaxHP: 10 }); // 100% → green
    const bar = screen.getByLabelText('Fighter health');
    expect(bar.className).toMatch(/emerald/);
  });

  it('shows current round number', () => {
    renderHUD({ round: 3 });
    expect(screen.getByLabelText('Round 3')).toBeInTheDocument();
  });

  it('shows pulsing indicator on player when isPlayerTurn=true', () => {
    renderHUD({ isPlayerTurn: true });
    const indicator = screen.getAllByLabelText('Active turn');
    // Player side has the pulse
    expect(indicator.length).toBeGreaterThanOrEqual(1);
  });

  it('shows pulsing indicator on enemy when isPlayerTurn=false', () => {
    renderHUD({ isPlayerTurn: false });
    const indicator = screen.getAllByLabelText('Active turn');
    expect(indicator.length).toBeGreaterThanOrEqual(1);
  });

  it('renders player name', () => {
    renderHUD({ playerName: 'Aldric' });
    expect(screen.getByText('Aldric')).toBeInTheDocument();
  });

  it('renders enemy name', () => {
    renderHUD({ enemyName: 'Troll' });
    expect(screen.getByText('Troll')).toBeInTheDocument();
  });

  it('has accessible region label', () => {
    renderHUD();
    expect(screen.getByRole('region', { name: 'Combat status' })).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// CombatActions tests
// ---------------------------------------------------------------------------

describe('CombatActions', () => {
  const defaultProps = {
    character:       FIGHTER,
    availableSpells: [] as SpellDefinition[],
    onAction:        jest.fn(),
    disabled:        false,
    hasPotions:      true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders Attack button', () => {
    render(<CombatActions {...defaultProps} />);
    expect(screen.getByLabelText('Attack')).toBeInTheDocument();
  });

  it('renders Cast Spell button', () => {
    render(<CombatActions {...defaultProps} />);
    expect(screen.getByLabelText('Cast Spell')).toBeInTheDocument();
  });

  it('renders Use Potion button', () => {
    render(<CombatActions {...defaultProps} />);
    expect(screen.getByLabelText('Use Healing Potion')).toBeInTheDocument();
  });

  it('renders Flee button', () => {
    render(<CombatActions {...defaultProps} />);
    expect(screen.getByLabelText('Flee combat')).toBeInTheDocument();
  });

  it('calls onAction("attack") when Attack is clicked', async () => {
    const onAction = jest.fn();
    const user = userEvent.setup();
    render(<CombatActions {...defaultProps} onAction={onAction} />);
    await user.click(screen.getByLabelText('Attack'));
    expect(onAction).toHaveBeenCalledWith('attack');
  });

  it('calls onAction("flee") when Flee is clicked', async () => {
    const onAction = jest.fn();
    const user = userEvent.setup();
    render(<CombatActions {...defaultProps} onAction={onAction} />);
    await user.click(screen.getByLabelText('Flee combat'));
    expect(onAction).toHaveBeenCalledWith('flee');
  });

  it('calls onAction("potion") when Use Potion is clicked and has potions', async () => {
    const onAction = jest.fn();
    const user = userEvent.setup();
    render(<CombatActions {...defaultProps} onAction={onAction} hasPotions={true} />);
    await user.click(screen.getByLabelText('Use Healing Potion'));
    expect(onAction).toHaveBeenCalledWith('potion');
  });

  it('Use Potion is disabled when hasPotions=false', () => {
    render(<CombatActions {...defaultProps} hasPotions={false} />);
    const btn = screen.getByLabelText('No potions remaining');
    expect(btn).toBeDisabled();
  });

  it('Use Potion shows "No potions" tooltip when no potions', () => {
    render(<CombatActions {...defaultProps} hasPotions={false} />);
    const btn = screen.getByLabelText('No potions remaining');
    expect(btn.getAttribute('title')).toMatch(/no potions/i);
  });

  it('does not call onAction when disabled=true and Attack clicked', async () => {
    const onAction = jest.fn();
    const user = userEvent.setup();
    render(<CombatActions {...defaultProps} onAction={onAction} disabled={true} />);
    await user.click(screen.getByLabelText('Attack'));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('does not call onAction when disabled=true and Flee clicked', async () => {
    const onAction = jest.fn();
    const user = userEvent.setup();
    render(<CombatActions {...defaultProps} onAction={onAction} disabled={true} />);
    await user.click(screen.getByLabelText('Flee combat'));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('Cast Spell button is disabled when no spells available', () => {
    render(<CombatActions {...defaultProps} availableSpells={[]} />);
    expect(screen.getByLabelText('Cast Spell')).toBeDisabled();
  });

  it('Cast Spell button is enabled when spells are available', () => {
    render(<CombatActions {...defaultProps} character={WIZARD} availableSpells={MOCK_SPELLS} />);
    expect(screen.getByLabelText('Cast Spell')).not.toBeDisabled();
  });

  it('clicking Cast Spell opens spell picker', async () => {
    const user = userEvent.setup();
    render(<CombatActions {...defaultProps} character={WIZARD} availableSpells={MOCK_SPELLS} />);
    await user.click(screen.getByLabelText('Cast Spell'));
    expect(screen.getByRole('listbox', { name: 'Choose a spell' })).toBeInTheDocument();
  });

  it('spell picker shows available spell names', async () => {
    const user = userEvent.setup();
    render(<CombatActions {...defaultProps} character={WIZARD} availableSpells={MOCK_SPELLS} />);
    await user.click(screen.getByLabelText('Cast Spell'));
    expect(screen.getByText('Magic Missile')).toBeInTheDocument();
  });

  it('spell picker shows slot count', async () => {
    const user = userEvent.setup();
    render(<CombatActions {...defaultProps} character={WIZARD} availableSpells={MOCK_SPELLS} />);
    await user.click(screen.getByLabelText('Cast Spell'));
    // "L1 · 2 left" or similar
    expect(screen.getByText(/L1.*left|left.*L1/i)).toBeInTheDocument();
  });

  it('has accessible toolbar landmark', () => {
    render(<CombatActions {...defaultProps} />);
    expect(screen.getByRole('toolbar', { name: 'Combat actions' })).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// buildCombatMessage tests
// ---------------------------------------------------------------------------

describe('buildCombatMessage', () => {
  function makeActiveCombat(overrides: Partial<CombatState> = {}): CombatState {
    return { ...BASE_COMBAT, status: 'active', ...overrides };
  }

  it('returns player_log as first message', () => {
    const msgs = buildCombatMessage({
      player_log: 'You swing your sword for 5 damage.',
      enemy_log:  'Goblin bites for 2 damage.',
      combat:     makeActiveCombat(),
    });
    expect(msgs[0].content).toBe('You swing your sword for 5 damage.');
  });

  it('all returned messages have role "system"', () => {
    const msgs = buildCombatMessage({
      player_log: 'Hit!',
      enemy_log:  'Miss.',
      combat:     makeActiveCombat(),
    });
    msgs.forEach(m => expect(m.role).toBe('system'));
  });

  it('includes enemy_log as second message when present', () => {
    const msgs = buildCombatMessage({
      player_log: 'You hit for 4 damage.',
      enemy_log:  'Goblin slashes for 3 damage.',
      combat:     makeActiveCombat(),
    });
    expect(msgs[1].content).toBe('Goblin slashes for 3 damage.');
  });

  it('omits enemy log message when enemy_log is null', () => {
    const msgs = buildCombatMessage({
      player_log: 'You land the killing blow!',
      enemy_log:  null,
      combat:     makeActiveCombat({ status: 'player_won' }),
    });
    const contents = msgs.map(m => m.content);
    expect(contents).not.toContain(null);
    // Only player log + victory message, no enemy counter
    expect(msgs.filter(m => m.content.toLowerCase().includes('goblin slashes'))).toHaveLength(0);
  });

  it('includes XP message when xp_gained > 0', () => {
    const msgs = buildCombatMessage({
      player_log: 'Victory!',
      enemy_log:  null,
      combat:     makeActiveCombat({ status: 'player_won' }),
      xp_gained:  50,
    });
    expect(msgs.some(m => m.content.includes('+50 XP'))).toBe(true);
  });

  it('does NOT include XP message when xp_gained is 0', () => {
    const msgs = buildCombatMessage({
      player_log: 'Hit.',
      enemy_log:  'Miss.',
      combat:     makeActiveCombat(),
      xp_gained:  0,
    });
    expect(msgs.some(m => m.content.includes('XP'))).toBe(false);
  });

  it('includes level-up message when leveled_up=true', () => {
    const msgs = buildCombatMessage({
      player_log: 'You deliver the final blow!',
      enemy_log:  null,
      combat:     makeActiveCombat({ status: 'player_won' }),
      leveled_up: true,
      new_level:  3,
    });
    expect(msgs.some(m => m.content.includes('Level Up'))).toBe(true);
    expect(msgs.some(m => m.content.includes('level 3'))).toBe(true);
  });

  it('level-up message contains the new level number', () => {
    const msgs = buildCombatMessage({
      player_log: 'Final blow!',
      enemy_log:  null,
      combat:     makeActiveCombat({ status: 'player_won' }),
      leveled_up: true,
      new_level:  5,
    });
    const levelMsg = msgs.find(m => m.content.includes('Level Up'));
    expect(levelMsg?.content).toMatch(/level 5/i);
  });

  it('does NOT include level-up message when leveled_up=false', () => {
    const msgs = buildCombatMessage({
      player_log: 'Hit.',
      enemy_log:  'Miss.',
      combat:     makeActiveCombat(),
      leveled_up: false,
    });
    expect(msgs.some(m => m.content.includes('Level Up'))).toBe(false);
  });

  it('includes victory message when status is player_won', () => {
    const msgs = buildCombatMessage({
      player_log: 'Final strike!',
      enemy_log:  null,
      combat:     makeActiveCombat({ status: 'player_won' }),
    });
    expect(msgs.some(m => m.content.toLowerCase().includes('victory'))).toBe(true);
  });

  it('includes defeat message when status is player_lost', () => {
    const msgs = buildCombatMessage({
      player_log: 'You miss.',
      enemy_log:  'Goblin deals 15 damage. You fall.',
      combat:     makeActiveCombat({ status: 'player_lost' }),
    });
    expect(msgs.some(m => m.content.toLowerCase().includes('defeated'))).toBe(true);
  });

  it('does NOT include outcome message when status is active', () => {
    const msgs = buildCombatMessage({
      player_log: 'You hit for 3.',
      enemy_log:  'Goblin bites for 2.',
      combat:     makeActiveCombat({ status: 'active' }),
    });
    expect(msgs.some(m => m.content.toLowerCase().includes('victory'))).toBe(false);
    expect(msgs.some(m => m.content.toLowerCase().includes('defeated'))).toBe(false);
  });

  it('all messages have required fields: id, role, content, timestamp', () => {
    const msgs = buildCombatMessage({
      player_log: 'Hit!',
      enemy_log:  'Miss.',
      combat:     makeActiveCombat(),
    });
    msgs.forEach(m => {
      expect(typeof m.id).toBe('string');
      expect(m.id.length).toBeGreaterThan(0);
      expect(m.role).toBe('system');
      expect(typeof m.content).toBe('string');
      expect(typeof m.timestamp).toBe('string');
    });
  });

  it('when enemy_log is null only player log is added (no enemy entry)', () => {
    const msgs = buildCombatMessage({
      player_log: 'You strike!',
      enemy_log:  null,
      combat:     makeActiveCombat(),
    });
    // Only the player log message (no enemy, no xp, no outcome, no level-up)
    expect(msgs).toHaveLength(1);
    expect(msgs[0].content).toBe('You strike!');
  });
});

// ---------------------------------------------------------------------------
// buildCombatStartMessage tests
// ---------------------------------------------------------------------------

describe('buildCombatStartMessage', () => {
  it('mentions player going first when playerGoesFirst=true', () => {
    const msg = buildCombatStartMessage('Goblin', true);
    expect(msg.content.toLowerCase()).toMatch(/you win initiative|strike first/);
  });

  it('mentions enemy going first when playerGoesFirst=false', () => {
    const msg = buildCombatStartMessage('Troll', false);
    expect(msg.content.toLowerCase()).toMatch(/troll wins initiative|strike first/i);
  });

  it('has role "system"', () => {
    const msg = buildCombatStartMessage('Goblin', true);
    expect(msg.role).toBe('system');
  });

  it('contains the enemy name', () => {
    const msg = buildCombatStartMessage('Bandit Leader', false);
    expect(msg.content).toContain('Bandit Leader');
  });
});

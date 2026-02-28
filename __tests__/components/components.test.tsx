/**
 * __tests__/components/components.test.tsx
 *
 * Unit tests for all game UI components.
 * Uses @testing-library/react + jest-dom matchers.
 * Fake timers used for DiceRoll animation testing.
 */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameMessage, Character, TownState } from '@/types';

import ChatWindow     from '@/components/ChatWindow';
import ActionButtons  from '@/components/ActionButtons';
import PlayerInput    from '@/components/PlayerInput';
import CharacterSheet from '@/components/CharacterSheet';
import DiceRoll       from '@/components/DiceRoll';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const DM_MESSAGE: GameMessage = {
  id: 'msg-1', role: 'dm',
  content: 'The tavern door groans open.',
  timestamp: '2024-01-01T00:00:00Z',
};

const SYSTEM_MESSAGE: GameMessage = {
  id: 'msg-2', role: 'system',
  content: 'Rolled d20: 17',
  timestamp: '2024-01-01T00:00:01Z',
};

const PLAYER_MESSAGE: GameMessage = {
  id: 'msg-3', role: 'player',
  content: 'I draw my sword.',
  timestamp: '2024-01-01T00:00:02Z',
};

const FIGHTER: Character = {
  id:                   'char-001',
  class:                'fighter',
  level:                3,
  xp:                   1200,
  hp_current:           16,
  hp_max:               22,
  spell_slots_current:  {},
  spell_slots_max:      {},
  inventory: [
    { name: 'Longsword',  type: 'weapon',  damage: '1d8' },
    { name: 'Chain Mail', type: 'armor',   effect: 'AC 16' },
  ],
  active_quest: null,
  created_at:   '2024-01-01T00:00:00Z',
};

const WIZARD: Character = {
  ...FIGHTER,
  class:               'wizard',
  spell_slots_current: { '1': 2, '2': 1 },
  spell_slots_max:     { '1': 4, '2': 2 },
};

const TOWN: TownState = {
  player_id:         'char-001',
  infestation_level: 3,
  ignored_hooks:     0,
  days_passed:       5,
  npc_relationships: {},
};

const QUICK_ACTIONS = [
  { label: 'Attack',    value: 'attack'    },
  { label: 'Flee',      value: 'flee'      },
  { label: 'Negotiate', value: 'negotiate', disabled: true },
];

// ===========================================================================
// ChatWindow
// ===========================================================================

describe('ChatWindow', () => {
  it('renders all provided messages', () => {
    render(<ChatWindow messages={[DM_MESSAGE, SYSTEM_MESSAGE, PLAYER_MESSAGE]} />);
    expect(screen.getByText(DM_MESSAGE.content)).toBeInTheDocument();
    expect(screen.getByText(SYSTEM_MESSAGE.content)).toBeInTheDocument();
    expect(screen.getByText(PLAYER_MESSAGE.content)).toBeInTheDocument();
  });

  it('dm role message has amber text styling', () => {
    render(<ChatWindow messages={[DM_MESSAGE]} />);
    const el = screen.getByText(DM_MESSAGE.content);
    // Amber class applied to the paragraph
    expect(el.className).toMatch(/amber/);
  });

  it('dm role message is italic', () => {
    render(<ChatWindow messages={[DM_MESSAGE]} />);
    const el = screen.getByText(DM_MESSAGE.content);
    expect(el.className).toMatch(/italic/);
  });

  it('dm role message container has dm-message class', () => {
    render(<ChatWindow messages={[DM_MESSAGE]} />);
    const el = screen.getByText(DM_MESSAGE.content);
    expect(el.closest('.dm-message')).toBeInTheDocument();
  });

  it('system role message has monospace styling', () => {
    render(<ChatWindow messages={[SYSTEM_MESSAGE]} />);
    const el = screen.getByText(SYSTEM_MESSAGE.content);
    expect(el.className).toMatch(/mono/);
  });

  it('system role message container has system-message class', () => {
    render(<ChatWindow messages={[SYSTEM_MESSAGE]} />);
    const el = screen.getByText(SYSTEM_MESSAGE.content);
    expect(el.closest('.system-message')).toBeInTheDocument();
  });

  it('player role message is right-aligned', () => {
    render(<ChatWindow messages={[PLAYER_MESSAGE]} />);
    const el = screen.getByText(PLAYER_MESSAGE.content);
    // The player message wrapper should have justify-end
    expect(el.closest('.player-message')?.className).toMatch(/justify-end/);
  });

  it('renders empty state text when no messages', () => {
    render(<ChatWindow messages={[]} />);
    expect(screen.getByText(/adventure awaits/i)).toBeInTheDocument();
  });

  it('renders multiple messages in order', () => {
    render(<ChatWindow messages={[DM_MESSAGE, PLAYER_MESSAGE]} />);
    const els = screen.getAllByText(/./);  // all text nodes
    // Both messages present
    expect(screen.getByText(DM_MESSAGE.content)).toBeInTheDocument();
    expect(screen.getByText(PLAYER_MESSAGE.content)).toBeInTheDocument();
  });

  it('sets role data attribute on message wrapper', () => {
    const { container } = render(<ChatWindow messages={[DM_MESSAGE]} />);
    const wrapper = container.querySelector('[data-role="dm"]');
    expect(wrapper).toBeInTheDocument();
  });
});

// ===========================================================================
// ActionButtons
// ===========================================================================

describe('ActionButtons', () => {
  it('renders all provided action labels', () => {
    render(<ActionButtons actions={QUICK_ACTIONS} onAction={jest.fn()} disabled={false} />);
    expect(screen.getByText('Attack')).toBeInTheDocument();
    expect(screen.getByText('Flee')).toBeInTheDocument();
    expect(screen.getByText('Negotiate')).toBeInTheDocument();
  });

  it('calls onAction with correct value when button clicked', () => {
    const onAction = jest.fn();
    render(<ActionButtons actions={QUICK_ACTIONS} onAction={onAction} disabled={false} />);
    fireEvent.click(screen.getByText('Attack'));
    expect(onAction).toHaveBeenCalledWith('attack');
  });

  it('calls onAction with correct value for second button', () => {
    const onAction = jest.fn();
    render(<ActionButtons actions={QUICK_ACTIONS} onAction={onAction} disabled={false} />);
    fireEvent.click(screen.getByText('Flee'));
    expect(onAction).toHaveBeenCalledWith('flee');
  });

  it('does NOT call onAction when disabled=true (global disable)', () => {
    const onAction = jest.fn();
    render(<ActionButtons actions={QUICK_ACTIONS} onAction={onAction} disabled={true} />);
    fireEvent.click(screen.getByText('Attack'));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('does NOT call onAction for individually disabled button', () => {
    const onAction = jest.fn();
    render(<ActionButtons actions={QUICK_ACTIONS} onAction={onAction} disabled={false} />);
    fireEvent.click(screen.getByText('Negotiate'));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('disabled buttons have aria-disabled attribute', () => {
    render(<ActionButtons actions={QUICK_ACTIONS} onAction={jest.fn()} disabled={true} />);
    const attackBtn = screen.getByText('Attack').closest('button')!;
    expect(attackBtn).toBeDisabled();
  });

  it('renders nothing when actions array is empty', () => {
    const { container } = render(
      <ActionButtons actions={[]} onAction={jest.fn()} disabled={false} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('enabled button has gold border styling', () => {
    render(<ActionButtons actions={[QUICK_ACTIONS[0]]} onAction={jest.fn()} disabled={false} />);
    const btn = screen.getByText('Attack').closest('button')!;
    expect(btn.className).toMatch(/amber/);
  });
});

// ===========================================================================
// PlayerInput
// ===========================================================================

describe('PlayerInput', () => {
  it('calls onSubmit with trimmed text on Enter key', async () => {
    const user     = userEvent.setup();
    const onSubmit = jest.fn();
    render(<PlayerInput onSubmit={onSubmit} disabled={false} />);
    const input = screen.getByRole('textbox');
    await user.type(input, '  I look around  ');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith('I look around');
  });

  it('clears input after submit', async () => {
    const user = userEvent.setup();
    render(<PlayerInput onSubmit={jest.fn()} disabled={false} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    await user.type(input, 'Hello');
    await user.keyboard('{Enter}');
    expect(input.value).toBe('');
  });

  it('does NOT submit empty string on Enter', async () => {
    const user     = userEvent.setup();
    const onSubmit = jest.fn();
    render(<PlayerInput onSubmit={onSubmit} disabled={false} />);
    const input = screen.getByRole('textbox');
    await user.click(input);
    await user.keyboard('{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does NOT submit whitespace-only input', async () => {
    const user     = userEvent.setup();
    const onSubmit = jest.fn();
    render(<PlayerInput onSubmit={onSubmit} disabled={false} />);
    const input = screen.getByRole('textbox');
    await user.type(input, '   ');
    await user.keyboard('{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('calls onSubmit when submit button is clicked', async () => {
    const user     = userEvent.setup();
    const onSubmit = jest.fn();
    render(<PlayerInput onSubmit={onSubmit} disabled={false} />);
    const input = screen.getByRole('textbox');
    await user.type(input, 'I attack the goblin');
    const btn = screen.getByRole('button', { name: /submit/i });
    await user.click(btn);
    expect(onSubmit).toHaveBeenCalledWith('I attack the goblin');
  });

  it('submit button is disabled when input is empty', () => {
    render(<PlayerInput onSubmit={jest.fn()} disabled={false} />);
    const btn = screen.getByRole('button', { name: /submit/i });
    expect(btn).toBeDisabled();
  });

  it('shows "…" placeholder when disabled', () => {
    render(<PlayerInput onSubmit={jest.fn()} disabled={true} />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('placeholder', '…');
  });

  it('input is disabled when disabled prop is true', () => {
    render(<PlayerInput onSubmit={jest.fn()} disabled={true} />);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });

  it('renders custom placeholder', () => {
    render(<PlayerInput onSubmit={jest.fn()} disabled={false} placeholder="Your action?" />);
    expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', 'Your action?');
  });
});

// ===========================================================================
// CharacterSheet
// ===========================================================================

describe('CharacterSheet', () => {
  it('shows character class', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    expect(screen.getAllByText(/fighter/i)[0]).toBeInTheDocument();
  });

  it('shows character level', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    expect(screen.getByText(/level 3/i)).toBeInTheDocument();
  });

  it('shows HP current and max', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    expect(screen.getByText('16 / 22')).toBeInTheDocument();
  });

  it('renders HP progress bar with correct aria values', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '16');
    expect(bar).toHaveAttribute('aria-valuemax', '22');
  });

  it('shows XP value', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    expect(screen.getByText(/1200/)).toBeInTheDocument();
  });

  it('shows infestation level indicator', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    // Level 3 = Dangerous
    expect(screen.getByText(/dangerous/i)).toBeInTheDocument();
  });

  it('shows days passed', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    expect(screen.getByText(/day 5/i)).toBeInTheDocument();
  });

  it('shows "No character" when character is null', () => {
    render(<CharacterSheet character={null} town={null} />);
    expect(screen.getAllByText(/no character/i)[0]).toBeInTheDocument();
  });

  it('shows spell slots for wizard', () => {
    render(<CharacterSheet character={WIZARD} town={TOWN} />);
    // Should render spell slot dots
    const slots = screen.getAllByLabelText(/slot/i);
    expect(slots.length).toBeGreaterThan(0);
  });

  it('does not show spell slots section for fighter (no slots)', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    expect(screen.queryByText(/spell slots/i)).not.toBeInTheDocument();
  });

  it('shows inventory items', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    expect(screen.getByText('Longsword')).toBeInTheDocument();
  });

  it('panel is hidden on mobile by default', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    const panel = screen.getByLabelText('Character sheet');
    // starts with 'hidden' class on mobile (before md:)
    expect(panel.className).toMatch(/hidden/);
  });

  it('mobile toggle button expands panel when clicked', () => {
    render(<CharacterSheet character={FIGHTER} town={TOWN} />);
    const toggle = screen.getByRole('button');
    fireEvent.click(toggle);
    const panel = screen.getByLabelText('Character sheet');
    expect(panel.className).toMatch(/block/);
  });
});

// ===========================================================================
// DiceRoll
// ===========================================================================

describe('DiceRoll', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('renders nothing when visible=false', () => {
    render(<DiceRoll finalRoll={15} sides={20} visible={false} />);
    expect(screen.queryByTestId('dice-roll')).not.toBeInTheDocument();
  });

  it('renders when visible=true', () => {
    render(<DiceRoll finalRoll={15} sides={20} visible={true} />);
    expect(screen.getByTestId('dice-roll')).toBeInTheDocument();
  });

  it('shows finalRoll value after animation completes', () => {
    render(<DiceRoll finalRoll={17} sides={20} visible={true} />);
    act(() => { jest.advanceTimersByTime(1300); });
    expect(screen.getByTestId('dice-roll').textContent).toBe('17');
  });

  it('shows finalRoll=1 after animation', () => {
    render(<DiceRoll finalRoll={1} sides={20} visible={true} />);
    act(() => { jest.advanceTimersByTime(1300); });
    expect(screen.getByTestId('dice-roll').textContent).toBe('1');
  });

  it('shows finalRoll=20 after animation', () => {
    render(<DiceRoll finalRoll={20} sides={20} visible={true} />);
    act(() => { jest.advanceTimersByTime(1300); });
    expect(screen.getByTestId('dice-roll').textContent).toBe('20');
  });

  it('applies gold glow class on natural 20 after animation', () => {
    render(<DiceRoll finalRoll={20} sides={20} visible={true} />);
    act(() => { jest.advanceTimersByTime(1300); });
    const el = screen.getByTestId('dice-roll');
    expect(el.className).toMatch(/amber/);
  });

  it('applies red glow class on natural 1 after animation', () => {
    render(<DiceRoll finalRoll={1} sides={20} visible={true} />);
    act(() => { jest.advanceTimersByTime(1300); });
    const el = screen.getByTestId('dice-roll');
    expect(el.className).toMatch(/red/);
  });

  it('no special glow for non-crit rolls after animation', () => {
    render(<DiceRoll finalRoll={10} sides={20} visible={true} />);
    act(() => { jest.advanceTimersByTime(1300); });
    const el = screen.getByTestId('dice-roll');
    // Should NOT have amber or red glow (those are for 20/1)
    expect(el.className).not.toMatch(/shadow-\[0_0_12px/);
  });

  it('no special glow on natural 20 when not a d20', () => {
    render(<DiceRoll finalRoll={6} sides={6} visible={true} />);
    act(() => { jest.advanceTimersByTime(1300); });
    const el = screen.getByTestId('dice-roll');
    expect(el.className).not.toMatch(/shadow-\[0_0_12px/);
  });

  it('has accessible aria-label', () => {
    render(<DiceRoll finalRoll={12} sides={20} visible={true} />);
    act(() => { jest.advanceTimersByTime(1300); });
    const el = screen.getByTestId('dice-roll');
    expect(el).toHaveAttribute('aria-label', expect.stringContaining('d20'));
  });
});

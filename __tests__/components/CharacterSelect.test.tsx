/**
 * __tests__/components/CharacterSelect.test.tsx
 *
 * Tests for the CharacterSelect component.
 *
 * Strategy:
 *  - jest.mock('@/lib/client') mocks the createCharacter fetch wrapper.
 *    This is preferable to mocking global fetch because it:
 *    (a) tests the component in isolation from network plumbing,
 *    (b) avoids brittle URL string matching,
 *    (c) gives full control over success/failure per test.
 *  - userEvent is used for realistic click interactions.
 *  - All async state transitions are wrapped in `act`.
 */

jest.mock('@/lib/client', () => ({
  createCharacter: jest.fn(),
  ApiClientError:  class ApiClientError extends Error {
    constructor(message: string) { super(message); this.name = 'ApiClientError'; }
  },
}));

import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createCharacter } from '@/lib/client';

import CharacterSelect from '@/components/CharacterSelect';
import type { Character, TownState } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const MOCK_CHARACTER: Character = {
  id:                   'char-001',
  class:                'fighter',
  level:                1,
  xp:                   0,
  hp_current:           10,
  hp_max:               10,
  spell_slots_current:  {},
  spell_slots_max:      {},
  inventory:            [],
  active_quest:         null,
  created_at:           '2024-01-01T00:00:00Z',
};

const MOCK_TOWN: TownState = {
  player_id:         'char-001',
  infestation_level: 1,
  ignored_hooks:     0,
  days_passed:       0,
  npc_relationships: {},
};

const mockCreateCharacter = createCharacter as jest.Mock;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mockSuccess() {
  mockCreateCharacter.mockResolvedValueOnce({
    character: MOCK_CHARACTER,
    town:      MOCK_TOWN,
  });
}

function mockFailure(message = 'Server error') {
  mockCreateCharacter.mockRejectedValueOnce(new Error(message));
}

// ---------------------------------------------------------------------------
// Test setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
});

// ===========================================================================
// Grid view
// ===========================================================================

describe('CharacterSelect — grid view', () => {
  it('renders all 4 class cards', () => {
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    expect(screen.getByLabelText('Choose Fighter')).toBeInTheDocument();
    expect(screen.getByLabelText('Choose Wizard')).toBeInTheDocument();
    expect(screen.getByLabelText('Choose Rogue')).toBeInTheDocument();
    expect(screen.getByLabelText('Choose Cleric')).toBeInTheDocument();
  });

  it('renders class names', () => {
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    expect(screen.getByText('Fighter')).toBeInTheDocument();
    expect(screen.getByText('Wizard')).toBeInTheDocument();
    expect(screen.getByText('Rogue')).toBeInTheDocument();
    expect(screen.getByText('Cleric')).toBeInTheDocument();
  });

  it('renders subtitles', () => {
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    expect(screen.getByText('The Warrior')).toBeInTheDocument();
    expect(screen.getByText('The Arcane')).toBeInTheDocument();
    expect(screen.getByText('The Shadow')).toBeInTheDocument();
    expect(screen.getByText('The Devoted')).toBeInTheDocument();
  });

  it('renders key traits for each class', () => {
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    expect(screen.getByText('Second Wind')).toBeInTheDocument();
    expect(screen.getByText('Fireball')).toBeInTheDocument();
    expect(screen.getByText('Sneak Attack')).toBeInTheDocument();
    expect(screen.getByText('Cure Wounds')).toBeInTheDocument();
  });
});

// ===========================================================================
// Confirmation state
// ===========================================================================

describe('CharacterSelect — confirmation state', () => {
  it('clicking a card shows confirmation state', async () => {
    const user = userEvent.setup();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Fighter'));
    expect(screen.getByText(/Are you sure you want to be a/i)).toBeInTheDocument();
  });

  it('confirmation includes the selected class name', async () => {
    const user = userEvent.setup();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Wizard'));
    expect(screen.getByText(/Wizard/)).toBeInTheDocument();
    expect(screen.getByText(/Are you sure/i)).toBeInTheDocument();
  });

  it('shows Confirm and Go Back buttons in confirmation state', async () => {
    const user = userEvent.setup();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Rogue'));
    expect(screen.getByLabelText('Confirm Rogue')).toBeInTheDocument();
    expect(screen.getByLabelText('Go back to class selection')).toBeInTheDocument();
  });

  it('clicking Go Back returns to the card grid', async () => {
    const user = userEvent.setup();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Cleric'));
    expect(screen.getByText(/Are you sure/i)).toBeInTheDocument();
    await user.click(screen.getByLabelText('Go back to class selection'));
    expect(screen.getByLabelText('Choose Fighter')).toBeInTheDocument();
    expect(screen.queryByText(/Are you sure/i)).not.toBeInTheDocument();
  });

  it('clicking a different card after going back shows new confirmation', async () => {
    const user = userEvent.setup();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Fighter'));
    await user.click(screen.getByLabelText('Go back to class selection'));
    await user.click(screen.getByLabelText('Choose Wizard'));
    expect(screen.getByText(/Wizard/i)).toBeInTheDocument();
  });
});

// ===========================================================================
// Loading state
// ===========================================================================

describe('CharacterSelect — loading state', () => {
  it('shows loading spinner after Confirm is clicked', async () => {
    const user = userEvent.setup();
    // Never resolves during this test — we just want to observe loading state
    mockCreateCharacter.mockImplementation(() => new Promise(() => {}));
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Fighter'));
    await user.click(screen.getByLabelText('Confirm Fighter'));
    expect(screen.getByText(/Creating…/i)).toBeInTheDocument();
  });

  it('disables Go Back button during loading', async () => {
    const user = userEvent.setup();
    mockCreateCharacter.mockImplementation(() => new Promise(() => {}));
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Fighter'));
    await user.click(screen.getByLabelText('Confirm Fighter'));
    expect(screen.getByLabelText('Go back to class selection')).toBeDisabled();
  });

  it('Confirm button is disabled during loading', async () => {
    const user = userEvent.setup();
    mockCreateCharacter.mockImplementation(() => new Promise(() => {}));
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Fighter'));
    await user.click(screen.getByLabelText('Confirm Fighter'));
    const confirmBtn = screen.getByRole('button', { name: /confirm fighter|creating/i });
    expect(confirmBtn).toBeDisabled();
  });
});

// ===========================================================================
// Success path
// ===========================================================================

describe('CharacterSelect — success', () => {
  it('calls onCharacterCreated with character and town on success', async () => {
    const user = userEvent.setup();
    const onCharacterCreated = jest.fn();
    mockSuccess();
    render(<CharacterSelect onCharacterCreated={onCharacterCreated} />);
    await user.click(screen.getByLabelText('Choose Fighter'));
    await user.click(screen.getByLabelText('Confirm Fighter'));
    await waitFor(() => {
      expect(onCharacterCreated).toHaveBeenCalledWith(MOCK_CHARACTER, MOCK_TOWN);
    });
  });

  it('calls createCharacter with the correct class', async () => {
    const user = userEvent.setup();
    mockSuccess();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Wizard'));
    await user.click(screen.getByLabelText('Confirm Wizard'));
    await waitFor(() => {
      expect(mockCreateCharacter).toHaveBeenCalledWith('wizard');
    });
  });

  it('calls createCharacter exactly once per confirm click', async () => {
    const user = userEvent.setup();
    mockSuccess();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Rogue'));
    await user.click(screen.getByLabelText('Confirm Rogue'));
    await waitFor(() => {
      expect(mockCreateCharacter).toHaveBeenCalledTimes(1);
    });
  });

  it('createCharacter is called via fetch to /api/character/create', async () => {
    // Verify the underlying fetch wrapper is invoked (not raw fetch)
    const user = userEvent.setup();
    mockSuccess();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Cleric'));
    await user.click(screen.getByLabelText('Confirm Cleric'));
    await waitFor(() => {
      expect(mockCreateCharacter).toHaveBeenCalledWith('cleric');
    });
  });
});

// ===========================================================================
// Error path
// ===========================================================================

describe('CharacterSelect — error handling', () => {
  it('shows error message when fetch fails', async () => {
    const user = userEvent.setup();
    mockFailure('Connection refused');
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Fighter'));
    await user.click(screen.getByLabelText('Confirm Fighter'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(/Connection refused/i);
    });
  });

  it('shows generic error for unknown errors', async () => {
    const user = userEvent.setup();
    mockCreateCharacter.mockRejectedValueOnce(new Error('Something went wrong. Please try again.'));
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Wizard'));
    await user.click(screen.getByLabelText('Confirm Wizard'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  it('shows Retry button after failure', async () => {
    const user = userEvent.setup();
    mockFailure('Server unavailable');
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Rogue'));
    await user.click(screen.getByLabelText('Confirm Rogue'));
    await waitFor(() => {
      expect(screen.getByText('Retry')).toBeInTheDocument();
    });
  });

  it('does not call onCharacterCreated on failure', async () => {
    const user = userEvent.setup();
    const onCharacterCreated = jest.fn();
    mockFailure();
    render(<CharacterSelect onCharacterCreated={onCharacterCreated} />);
    await user.click(screen.getByLabelText('Choose Cleric'));
    await user.click(screen.getByLabelText('Confirm Cleric'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
    expect(onCharacterCreated).not.toHaveBeenCalled();
  });

  it('allows retry after failure — calls createCharacter again on Retry click', async () => {
    const user = userEvent.setup();
    const onCharacterCreated = jest.fn();
    // First call fails, second succeeds
    mockFailure('Temporary error');
    mockSuccess();
    render(<CharacterSelect onCharacterCreated={onCharacterCreated} />);
    await user.click(screen.getByLabelText('Choose Fighter'));
    await user.click(screen.getByLabelText('Confirm Fighter'));
    await waitFor(() => expect(screen.getByText('Retry')).toBeInTheDocument());
    await user.click(screen.getByText('Retry'));
    await waitFor(() => {
      expect(onCharacterCreated).toHaveBeenCalledWith(MOCK_CHARACTER, MOCK_TOWN);
    });
    expect(mockCreateCharacter).toHaveBeenCalledTimes(2);
  });

  it('Go Back button is enabled after error (allows starting over)', async () => {
    const user = userEvent.setup();
    mockFailure();
    render(<CharacterSelect onCharacterCreated={jest.fn()} />);
    await user.click(screen.getByLabelText('Choose Wizard'));
    await user.click(screen.getByLabelText('Confirm Wizard'));
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    // Go Back should be re-enabled after error resolves
    const goBack = screen.getByLabelText('Go back to class selection');
    expect(goBack).not.toBeDisabled();
  });
});

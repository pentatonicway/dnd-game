/**
 * __tests__/components/InventoryPanel.test.tsx
 *
 * Tests for the InventoryPanel component.
 * The panel is collapsed by default; tests expand it via the toggle button.
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InventoryPanel from '@/components/InventoryPanel';
import type { InventoryItem } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const LONGSWORD: InventoryItem = { name: 'Longsword',      type: 'weapon',     damage: '1d8+0' };
const CHAIN_MAIL: InventoryItem = { name: 'Chain Mail',    type: 'armor',      effect: '+4_ac'  };
const HEALING_POTION: InventoryItem = { name: 'Healing Potion', type: 'consumable', effect: '2d4+2' };
const SECOND_POTION: InventoryItem  = { name: 'Healing Potion', type: 'consumable', effect: '2d4+2' };
const QUEST_SCROLL: InventoryItem   = { name: 'Merchant Seal',  type: 'quest'                       };

const FULL_INV: InventoryItem[] = [LONGSWORD, CHAIN_MAIL, HEALING_POTION, QUEST_SCROLL];

// ---------------------------------------------------------------------------
// Helper: render + open the panel
// ---------------------------------------------------------------------------

async function renderAndOpen(inventory: InventoryItem[]) {
  const user = userEvent.setup();
  render(<InventoryPanel inventory={inventory} />);
  await user.click(screen.getByRole('button'));
  return user;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('InventoryPanel — collapsed state', () => {
  it('renders the Inventory toggle button', () => {
    render(<InventoryPanel inventory={FULL_INV} />);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('toggle button has aria-expanded=false when closed', () => {
    render(<InventoryPanel inventory={[]} />);
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not show panel content when collapsed', () => {
    render(<InventoryPanel inventory={FULL_INV} />);
    expect(screen.queryByTestId('inventory-panel')).not.toBeInTheDocument();
  });

  it('shows item count next to toggle', () => {
    render(<InventoryPanel inventory={FULL_INV} />);
    expect(screen.getByText(/4/)).toBeInTheDocument();
  });
});

describe('InventoryPanel — expanded state', () => {
  it('toggle opens the panel', async () => {
    await renderAndOpen(FULL_INV);
    expect(screen.getByTestId('inventory-panel')).toBeInTheDocument();
  });

  it('toggle button has aria-expanded=true when open', async () => {
    await renderAndOpen(FULL_INV);
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
  });

  it('renders Weapons section heading', async () => {
    await renderAndOpen([LONGSWORD]);
    expect(screen.getByText('Weapons')).toBeInTheDocument();
  });

  it('renders Armor section heading', async () => {
    await renderAndOpen([CHAIN_MAIL]);
    expect(screen.getByText('Armor')).toBeInTheDocument();
  });

  it('renders Consumables section heading', async () => {
    await renderAndOpen([HEALING_POTION]);
    expect(screen.getByText('Consumables')).toBeInTheDocument();
  });
});

describe('InventoryPanel — weapons', () => {
  it('renders a longsword in the weapons section', async () => {
    await renderAndOpen([LONGSWORD]);
    expect(screen.getByText(/Longsword/)).toBeInTheDocument();
  });

  it('includes damage notation for weapons', async () => {
    await renderAndOpen([LONGSWORD]);
    expect(screen.getByText(/1d8\+0/)).toBeInTheDocument();
  });

  it('shows "No items" when weapons section is empty', async () => {
    await renderAndOpen([HEALING_POTION]);
    // Weapons heading + "No items" below it
    const noItems = screen.getAllByText(/No items/i);
    expect(noItems.length).toBeGreaterThan(0);
  });
});

describe('InventoryPanel — armor', () => {
  it('renders Chain Mail in the armor section', async () => {
    await renderAndOpen([CHAIN_MAIL]);
    expect(screen.getByText(/Chain Mail/)).toBeInTheDocument();
  });

  it('includes effect notation for armor', async () => {
    await renderAndOpen([CHAIN_MAIL]);
    expect(screen.getByText(/\+4_ac/)).toBeInTheDocument();
  });
});

describe('InventoryPanel — consumables', () => {
  it('renders Healing Potion in the consumables section', async () => {
    await renderAndOpen([HEALING_POTION]);
    expect(screen.getByText(/Healing Potion/)).toBeInTheDocument();
  });

  it('shows both potions when two are present', async () => {
    await renderAndOpen([HEALING_POTION, SECOND_POTION]);
    const items = screen.getAllByText(/Healing Potion/);
    expect(items.length).toBeGreaterThanOrEqual(2);
  });

  it('shows "No items" when consumables section is empty', async () => {
    await renderAndOpen([LONGSWORD]);
    const noItems = screen.getAllByText(/No items/i);
    expect(noItems.length).toBeGreaterThan(0);
  });
});

describe('InventoryPanel — quest items', () => {
  it('does not show Quest Items section when none present', async () => {
    await renderAndOpen([LONGSWORD]);
    expect(screen.queryByText(/Quest Items/i)).not.toBeInTheDocument();
  });

  it('shows Quest Items section when a quest item is present', async () => {
    await renderAndOpen([QUEST_SCROLL]);
    expect(screen.getByText(/Quest Items/i)).toBeInTheDocument();
  });

  it('renders the quest item name', async () => {
    await renderAndOpen([QUEST_SCROLL]);
    expect(screen.getByText(/Merchant Seal/)).toBeInTheDocument();
  });
});

describe('InventoryPanel — empty inventory', () => {
  it('renders without crashing', async () => {
    await renderAndOpen([]);
    expect(screen.getByTestId('inventory-panel')).toBeInTheDocument();
  });

  it('shows "No items" for all populated sections', async () => {
    await renderAndOpen([]);
    const noItems = screen.getAllByText(/No items/i);
    // At minimum Weapons + Armor + Consumables sections should show "No items"
    expect(noItems.length).toBeGreaterThanOrEqual(3);
  });
});

describe('InventoryPanel — toggle behaviour', () => {
  it('clicking toggle again closes the panel', async () => {
    const user = userEvent.setup();
    render(<InventoryPanel inventory={FULL_INV} />);
    const btn = screen.getByRole('button');
    await user.click(btn); // open
    await user.click(btn); // close
    expect(screen.queryByTestId('inventory-panel')).not.toBeInTheDocument();
  });
});

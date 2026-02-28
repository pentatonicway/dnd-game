'use client';

import { useState } from 'react';
import type { InventoryItem } from '@/types';
import { formatInventoryDisplay } from '@/engine/inventory';

interface InventoryPanelProps {
  inventory: InventoryItem[];
}

/** A single row in a grouped inventory section */
function ItemRow({ label }: { label: string }) {
  return (
    <li className="text-stone-400 font-mono text-xs leading-relaxed">{label}</li>
  );
}

/** A collapsible section (Weapons, Armor, etc.) */
function InventorySection({
  title,
  items,
}: {
  title: string;
  items: string[];
}) {
  return (
    <div className="space-y-1">
      <p className="text-stone-500 font-mono text-xs uppercase tracking-widest">
        {title}
      </p>
      {items.length === 0 ? (
        <p className="text-stone-700 font-mono text-xs italic">No items</p>
      ) : (
        <ul className="space-y-0.5 pl-2 border-l border-stone-800/60">
          {items.map((label, i) => (
            <ItemRow key={`${title}-${i}`} label={label} />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * InventoryPanel — grouped display of a character's inventory.
 *
 * Designed to be embedded inside CharacterSheet as a collapsible section.
 * Uses `formatInventoryDisplay` from the engine so display logic stays
 * centralised and testable.
 */
export default function InventoryPanel({ inventory }: InventoryPanelProps) {
  const [open, setOpen] = useState(false);

  const { weapons, armor, consumables, quest } = formatInventoryDisplay(inventory);
  const total = inventory.length;

  return (
    <div className="space-y-1">
      {/* Toggle header */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="inventory-panel-content"
        className="flex items-center justify-between w-full text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-600/50 rounded-sm"
      >
        <span className="text-stone-400 uppercase tracking-wider font-mono text-xs">
          Inventory
        </span>
        <span className="text-stone-600 font-mono text-xs">
          {open ? '▲' : '▼'} {total}
        </span>
      </button>

      {/* Panel content */}
      {open && (
        <div
          id="inventory-panel-content"
          className="space-y-3 pt-1"
          data-testid="inventory-panel"
        >
          <InventorySection title="Weapons"     items={weapons}     />
          <InventorySection title="Armor"       items={armor}       />
          <InventorySection title="Consumables" items={consumables} />
          {quest.length > 0 && (
            <InventorySection title="Quest Items" items={quest} />
          )}
        </div>
      )}
    </div>
  );
}

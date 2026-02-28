# D&D AI Adventure Game

An AI-powered Dungeons & Dragons adventure game built with Next.js 14.

## Stack

- **Next.js 14** (App Router) — React framework with file-based routing
- **TypeScript** — Static typing throughout
- **Tailwind CSS** — Utility-first styling
- **Jest + React Testing Library** — Unit and component testing
- **ESLint + Prettier** — Linting and code formatting

## Folder Structure

```
/src
  /app          ← Next.js App Router pages and layouts
  /components   ← Reusable React UI components
  /engine       ← Pure deterministic game logic (no React, no DB dependencies)
  /lib          ← DB client, AI client, and utility functions
  /types        ← Shared TypeScript interfaces (Character, CombatState, etc.)
  /api          ← Route handler utilities (actual routes live in /app/api)

/__tests__
  /engine       ← Unit tests for pure game logic
  /components   ← Component integration tests
```

## Getting Started

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Run tests
npm test

# Lint
npm run lint

# Format
npm run format
```

## Key Types

| Interface | Description |
|-----------|-------------|
| `Character` | Player character with class, level, HP, inventory, and spell slots |
| `InventoryItem` | Weapon, armor, consumable, or quest item |
| `TownState` | Tracks infestation level, NPC relationships, and days passed |
| `CombatState` | Active combat snapshot with HP, initiative, effects, and status |
| `GameMessage` | Chat message from the DM, player, or system |

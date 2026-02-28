# Oak Hollow — Manual QA Checklist

Complete this checklist before each release or after major changes.
Run `npm test` first; this checklist covers what automated tests cannot.

---

## Setup

```bash
cp .env.local.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, ANTHROPIC_API_KEY
npm install
npm run dev
# Open http://localhost:3000
```

---

## 1. Character Creation

- [ ] Page loads at `/` showing the Character Select screen
- [ ] All 4 class cards render: **Fighter**, **Wizard**, **Rogue**, **Cleric**
- [ ] Each card shows class name, brief description, and starting stats
- [ ] Clicking a card enters confirmation state (card highlights, "Create" button appears)
- [ ] Clicking a different card switches selection
- [ ] Pressing **Create** / **Begin** triggers the loading spinner
- [ ] After creation, transitions to Oak Hollow town hub
- [ ] Opening DM narration message appears in chat
- [ ] "Welcome to Oak Hollow" system message appears
- [ ] CharacterSheet panel shows correct class, level 1, full HP
- [ ] `localStorage` contains `solo_dnd_character_id`

**Test all 4 classes:**
| Class   | Expected Starting HP | Spell Slots? |
|---------|---------------------|--------------|
| Fighter | 10–12               | No           |
| Wizard  | 6–8                 | Yes (Level 1)|
| Rogue   | 8–10                | No           |
| Cleric  | 8–10                | Yes (Level 1)|

---

## 2. Town Hub

- [ ] Action buttons render: Explore Town, Visit Tavern, Check Notice Board
- [ ] **Explore Town** → DM message with scene description + explore sub-actions
- [ ] **Visit Tavern** → NPC dialogue from Gareth + tavern sub-actions
  - [ ] "Ask about rumors" → infestation-appropriate rumor + wilderness actions
  - [ ] "Order a drink" → flavor message, day counter increments
  - [ ] "Leave" → returns to main hub actions
- [ ] **Check Notice Board** → either triggers combat (70%) or "no hook" (30%)
- [ ] "thinking…" indicator appears while AI is being called
- [ ] Free-text input field accepts player messages
- [ ] DM responds to free-text input

---

## 3. Combat

### Starting Combat
- [ ] **Head to Wilderness** → 80% chance of encounter
- [ ] **Check Notice Board** → 70% chance of quest trigger → combat
- [ ] Combat HUD appears at top of chat window with:
  - [ ] Player HP bar (green/yellow/red based on %)
  - [ ] Enemy HP bar
  - [ ] Round counter
  - [ ] Pulsing dot on active side
- [ ] Combat intro DM narration in chat
- [ ] Initiative system message: "You win initiative" or "Enemy wins initiative"
- [ ] Combat action buttons replace town buttons: **Attack**, **Cast Spell** (if applicable), **Use Potion**, **Flee**

### Combat Turn Loop
- [ ] **Attack** → d20 dice animation plays (~1.2s) → result message appears
- [ ] Hit: damage shown in message + enemy HP bar drops
- [ ] Miss: miss message shown, no HP change
- [ ] Critical hit (nat 20): "CRITICAL HIT!" in message, extra damage
- [ ] Critical miss (nat 1): auto-miss message
- [ ] Enemy counter-attacks after player action (if still alive)
- [ ] Enemy HP reaches 0 → "Victory!" message

### Victory
- [ ] XP awarded: "+50 XP" (or relevant amount) in chat
- [ ] Character XP updates in CharacterSheet
- [ ] DM combat_end narration appears
- [ ] Returns to town hub buttons
- [ ] Combat HUD disappears

### Defeat
- [ ] Player HP reaches 0 → defeat message
- [ ] "You wake up back in Oak Hollow" message
- [ ] Character HP restored to half max (e.g., 5 of 10)
- [ ] Town infestation level may increase (majorFailure)
- [ ] Returns to town hub

### Flee
- [ ] **Flee** → immediate escape, no enemy roll
- [ ] Returns to town hub with escape message

---

## 4. Level Up

- [ ] Defeat enough enemies to reach Level 2 (300 XP for Fighter)
- [ ] "⚔ Level Up! You are now level 2!" message in chat
- [ ] "⭐ New abilities: [Feature Name]" message if features gained
- [ ] CharacterSheet panel updates: level shows 2, HP max increases
- [ ] Wizard/Cleric: spell slots max increases appropriately

---

## 5. Spells (Wizard / Cleric only)

- [ ] **Cast Spell** button is enabled for spellcasting classes
- [ ] Clicking opens the spell picker dropdown
- [ ] Available spells listed with level and remaining slots
- [ ] Spells with 0 slots remaining are grayed out / unclickable
- [ ] Casting a spell consumes a slot (visible in CharacterSheet)
- [ ] **Long Rest** restores all spell slots

---

## 6. Inventory & Potions

- [ ] CharacterSheet "Inventory" section is collapsible
- [ ] Opening shows items grouped: Weapons, Armor, Consumables
- [ ] Weapon damage shown (e.g., "Longsword (1d8+0)")
- [ ] **Use Potion** button available when Healing Potion in inventory
- [ ] Using potion: "You drink a Healing Potion and recover X HP" message
- [ ] Potion removed from inventory after use
- [ ] **Use Potion** button disabled / tooltip "No potions" when empty

---

## 7. Infestation System

- [ ] Ignoring 2 notice board hooks escalates infestation
- [ ] Infestation level shows in CharacterSheet
- [ ] Level description changes as infestation grows
- [ ] At level 3+: rumors change ("caravan attacked"), enemies scale
- [ ] At level 5: troll appears as boss enemy
- [ ] Player defeat also escalates infestation (majorFailure)
- [ ] Infestation change triggers a DM system message: "⬆ Infestation worsens: [description]"
- [ ] Winning fights can slow/prevent escalation

---

## 8. Long Rest

- [ ] **Long Rest** action available from town hub
- [ ] Shows session_recap narration in chat
- [ ] HP restored to maximum
- [ ] Spell slots fully restored (Wizard/Cleric)
- [ ] CharacterSheet reflects updated HP and spell slots
- [ ] Day counter increments

---

## 9. Session Persistence

- [ ] **Refresh page** → game state loads from saved session
- [ ] "── Session resumed ──" separator visible in chat
- [ ] Previous messages are present above the separator
- [ ] Session recap narration from AI appears after reload
- [ ] Character stats preserved correctly
- [ ] Town infestation level preserved

### New Game
- [ ] "New Game" button visible at bottom of CharacterSheet
- [ ] Clicking shows confirmation modal: "Start a new game? Your current progress will be lost."
- [ ] **Cancel** dismisses modal, game continues
- [ ] **Start Over** clears localStorage and reloads to Character Select

---

## 10. Error Handling

- [ ] **Missing AI key**: Narration falls back silently, no error shown to player
- [ ] **Network error on action**: "Something went wrong. Try again." message
- [ ] **Render error**: ErrorBoundary shows "The Dungeon Encountered a Problem" screen
- [ ] ErrorBoundary "Return to Town" button reloads the page
- [ ] "Your progress is saved" reassurance visible in ErrorBoundary screen
- [ ] Console shows error details (for developer)
- [ ] API routes return appropriate error messages for bad input

---

## 11. Responsive Layout

### Mobile (375px width)
- [ ] Single column layout (no side panel)
- [ ] Chat window fills screen
- [ ] Action buttons wrap cleanly
- [ ] Combat HUD is compact and readable
- [ ] Text is not cut off
- [ ] Tap targets are finger-sized (min 44px)
- [ ] CharacterSheet accessible (drawer / scroll)
- [ ] Spell picker usable on touch

### Tablet (768px width)
- [ ] Two-column layout activates
- [ ] CharacterSheet panel visible on right
- [ ] Chat window uses remaining space
- [ ] No horizontal scroll

### Desktop (1280px+)
- [ ] Comfortable reading width
- [ ] CharacterSheet panel full height
- [ ] Combat HUD centered and readable

---

## 12. Accessibility

- [ ] All interactive elements have accessible labels
- [ ] Combat HUD has `role="region"` with label
- [ ] Spell picker has `role="listbox"` with label
- [ ] Combat actions toolbar has `role="toolbar"` label
- [ ] HP bars have `role="progressbar"` with aria-valuenow
- [ ] Error boundary has `role="alert"`
- [ ] "thinking…" indicator has `aria-live="polite"`
- [ ] Keyboard navigation: Tab through action buttons, Enter activates

---

## 13. Edge Cases

- [ ] Starting a second combat immediately after winning the first
- [ ] Using the last potion in combat
- [ ] Casting the last spell slot
- [ ] Player at 1 HP entering combat
- [ ] Infestation at max level (5) — no further escalation
- [ ] Level cap reached — no further level-up (check LEVEL_CAP constant)
- [ ] Very long chat history — scroll still works
- [ ] Free-text input during combat — should be disabled

---

## Automated Test Coverage

Run before marking any item above as complete:

```bash
npm test -- --coverage
```

Current test targets:
- `__tests__/engine/` — dice, character, combat, spells, progression, infestation, inventory
- `__tests__/lib/` — ai, db, gameLoop, session
- `__tests__/components/` — components, CharacterSelect, CombatUI, InventoryPanel
- `__tests__/api/` — API routes
- `__tests__/integration/` — full game session flow

All tests should pass with 0 failures before release.

---

*Last updated: v15 (Integration Pass)*

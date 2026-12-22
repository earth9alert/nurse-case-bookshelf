# Everyday Use Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop work from being lost, make everything findable in one or two taps, and make flashcards remember.

**Architecture:** Pure logic goes in `src/utils/*` with a test beside it; components stay thin. New synced data uses the existing `useCloudDoc` hook with a `merge` function, as personal documents, so the database does not change.

**Tech Stack:** React 19, TypeScript 6, Vite 8, Supabase, vitest (new, dev only).

**Spec:** `docs/superpowers/specs/2026-12-22-everyday-use-design.md`

## Global Constraints

- Thai interface copy, same tone as today. No new runtime dependency. No SQL.
- localStorage keys start with `nurse-` (sign-out clears them); personal ones are listed in `PERSONAL_KEYS`.
- Parsers return objects with a fixed key order and sorted lists: Postgres jsonb reorders keys, and `useCloudDoc` compares JSON text.
- Checks before each commit: `npm test`, `npm run lint`, `npx tsc -b`.

## Review Focus

- A draft holding photos too big for localStorage: keep the text, drop the photos, say so. (Task 1)
- Two devices that each made rooms before this version: both sets survive the first sync. (Task 2)
- An old backup file with none of the new documents: imports as before and wipes nothing. (Task 2)
- A query of only spaces or HTML-like text (`<p>`): no crash, no match on markup. (Task 3)
- A due card whose text was edited or deleted: not counted, never blocks the count at 1. (Task 5)

### Task 1: Draft of the case being edited

**Files:** Create `src/utils/caseDraft.ts`, `src/utils/caseDraft.test.ts`. Modify `src/components/CaseEditor.tsx`, `src/App.tsx`, `src/utils/account.ts`, `package.json` (`"test": "vitest run"`).

**Interfaces — Produces:**
`NEW_CASE = 'new'`; `CaseDraft { key; savedAt; base; fields: DraftFields; photosDropped }`; `editableFields(c: SurgicalCase): DraftFields`; `fingerprint(f: DraftFields): string`; `saveDraft(key, fields, base): CaseDraft | null`; `loadDraft(key): CaseDraft | null`; `clearDraft(key)`; `listDrafts(): CaseDraft[]` (newest first); `applyDraft(c, draft): SurgicalCase`.

- [ ] Tests: round trip; applying keeps `sectionNotes`, `personaNotes`, `isFavorite` of the current case; quota error drops photos and sets `photosDropped`; only the 5 newest are kept; corrupt storage gives none.
- [ ] Implement; wire the editor (save 500 ms after a change, at once when the page hides or the editor closes; cleared on save and on a confirmed cancel; a choice card before the form when a draft exists).
- [ ] Home row "เขียนค้างไว้" and a toast with "เขียนต่อ" after leaving with a draft. `hasUnsyncedChanges` counts drafts.
- [ ] Commit.

### Task 2: Rooms sync, full backup

**Files:** Create `src/utils/rooms.ts` + test, `src/utils/backupDocs.ts` + test. Modify `src/hooks/useCategories.ts`, `src/hooks/useCloudDoc.ts`, `src/utils/backup.ts`, `src/components/BackupRestore.tsx`, `src/utils/account.ts`, `README.md`.

**Interfaces — Produces:**
`RoomsDoc { rooms: (Category & { at: number })[]; deleted: { id; at }[]; orderAt: number }`; `parseRooms(raw)` (also reads the old bare list); `mergeRooms(local, remote)`; `putRoom`, `removeRoom`, `moveRoom`; `ROOMS_DOC_KEY = 'rooms'`, `ROOMS_STORAGE_KEY = 'nurse-bookshelf-rooms'`; `migrateLegacyRooms()`.
`writeCloudDoc(storageKey, value)` in `useCloudDoc.ts`: stores, marks pending, tells mounted hooks.
`collectDocs()`, `readDocs(file)`, `docLabels(docs)`, `applyDocs(docs, merge)` in `backupDocs.ts`.

- [ ] Tests: the merge rules in the spec, both orders give the same result, merging twice changes nothing; old list is read; backup round trip of each document; old file has no docs; merge keeps money settings.
- [ ] Implement and wire. Commit.

### Task 3: Search everything

**Files:** Create `src/utils/search.ts` + test, `src/utils/searchIndex.ts`. Modify `src/components/SearchContent.tsx`, `SearchBar.tsx`, `CaseReader.tsx` (`initialSection`), `SurgeonNotes.tsx` and `ExperienceLog.tsx` (`initialQuery` / `initialYear`), `HandoverNotes.tsx`, `SutureGuide.tsx`, `AnatomyPage.tsx` (open one item), `src/data/tools.ts` (names and other words for each tool), `src/App.tsx`.

**Interfaces — Produces:**
`plainText(html)`, `normalizeText(s)`, `queryWords(q)`, `matchesWords(text, words)`; `SearchDoc { kind; id; title; subtitle; fields: { label; text; target? }[] }`; `SearchHit { doc; score; matched: string[]; snippet; target? }`; `searchDocs(docs, query): SearchHit[]`.

- [ ] Tests: any word order; all words needed; title beats body; HTML never matches; `เเ` finds `แ`; snippet holds the match; blank query gives none.
- [ ] Implement and wire; anatomy data loads on the first search. Commit.

### Task 4: Bottom bar

**Files:** Create `src/components/BottomNav.tsx`, `src/components/ToolGrid.tsx`, `src/components/ToolsSheet.tsx`, `src/styles/nav.css`. Modify `src/App.tsx`.

- [ ] One list of tools drives the home grid, the sheet and search. Switching tabs replaces the current history entry, so Back still ends at home. The search tab focuses the box inside the tap (iPhone keyboard).
- [ ] Hidden over 600 px, in `read`, `edit`, `editCategory`, `print`, and while typing. Page content and toasts clear the bar. Commit.

### Task 5: Flashcards that remember

**Files:** Create `src/utils/studyMemory.ts` + test, `src/utils/anatomyCards.ts`, `src/utils/sutureCards.ts`. Modify `src/utils/flashcardDeck.ts`, `src/utils/instruments.ts`, `src/components/Flashcards.tsx`, `LobbyHero.tsx`, `src/App.tsx`, `src/utils/backupDocs.ts`, `src/utils/account.ts`.

**Interfaces — Produces:**
`StudyMemory { cards: Record<string, CardMemory> }`, `CardMemory { box; due; at }` (`due` = day number); `dayNumber(d)`; `answered(memory, id, known, now)`; `mergeMemory`; `parseMemory`; `isDue(memory, id, today)`; `pickCards(cards, memory, today, limit)`.

- [ ] Tests: gaps 2, 5, 12, 30, 75; a miss is due tomorrow; correct before due changes nothing; merge keeps the newest answer; picking puts due first, then new, then the rest.
- [ ] Card ids for "next step" and highlight cards come from their text, not their position.
- [ ] Implement and wire; home button "ทบทวนวันนี้ N ใบ". Commit.

### Task 6: Check it all

- [ ] Tests, lint, types, production build. Walk every flow at 390 px, 820 px and 1280 px, light and dark. Fix, then review the whole branch.

# Comprehensive Bug Audit Report - Vue Chat Mention System

> **Audit Date:** January 1, 2026  
> **Auditor:** Technical Audit (Opus)  
> **Scope:** `ChatInput.vue`, `MentionPicker.vue`, `App.vue`, `utils.ts`, `mockData.ts`, `types.ts`

---

## Executive Summary

This audit identified **12 distinct issues** across the mention system. The most critical discovery is that **4 of these bugs share a common root cause**: the `handleMentionSelect()` function's destructive DOM rebuild pattern. Fixing this single function would resolve 33% of all issues.

---

## All Bugs - Sorted by Priority, then Category

---

### **[Priority: Critical / Highest]**

---

* **Issue Name (ID):** Multiple Mentions Not Retained (BUG-001)
* **Category:** Functional / Core Feature
* **Root Cause:**  
  In `ChatInput.vue`, the `handleMentionSelect()` function (lines 204-237) performs a destructive rebuild of the editor content:
  
  1. **Line 209:** `const text = getTextContent()` - calls `textContent` which strips all HTML, returning only plain text. Previous mention chips (which are `<span>` elements with `data-mention` attributes) are converted to their text representation only.
  2. **Line 215:** `editorRef.value.innerHTML = ''` - completely clears the DOM, destroying any existing mention chip elements.
  3. **Lines 217-229:** Rebuilds content using only `beforeAt` (plain text), the new chip, and `afterCursor` (plain text).
  
  The fundamental flaw is using `textContent` to extract content when the editor contains structured HTML elements. Previous chips are serialized to text (`@nginx-ingress`) and never reconstructed as chip elements.

* **Linked To:** BUG-002 (same innerHTML destruction pattern)
* **Impact:** Users cannot mention multiple entities in a single message. This breaks the core purpose of the mention feature. The `mentions` array in the send payload only ever contains 1 item, making multi-context queries impossible.

**Affected Code:**
```
ChatInput.vue:209  → const text = getTextContent()
ChatInput.vue:215  → editorRef.value.innerHTML = ''
ChatInput.vue:252-254 → getTextContent() uses textContent only
```

---

* **Issue Name (ID):** No Undo/Redo Functionality (BUG-002)
* **Category:** Functional / Accessibility / UX
* **Root Cause:**  
  The browser maintains an undo stack for `contenteditable` elements, but only when edits are made through:
  - User typing
  - `document.execCommand()` (deprecated but works)
  - `InputEvent` API with proper handling
  
  In `ChatInput.vue`, multiple operations bypass the undo stack:
  
  1. **Line 215:** `editorRef.value.innerHTML = ''` - direct innerHTML assignment
  2. **Lines 218, 226, 229:** `appendChild()` calls - direct DOM manipulation
  3. **Line 166:** `insertTextAtCursor()` uses `range.insertNode()` instead of `execCommand('insertText')`
  4. **Lines 354, 360:** `textContent = ` assignments in watcher and onMounted
  
  All these bypass the browser's native undo tracking, making Ctrl+Z/Cmd+Z non-functional after any mention operation.

* **Linked To:** BUG-001 (shares innerHTML destruction in handleMentionSelect)
* **Impact:** Professional users expect standard text editing shortcuts. The inability to undo is especially frustrating when accidentally selecting the wrong mention from a long list.

**Affected Code:**
```
ChatInput.vue:215    → editorRef.value.innerHTML = ''
ChatInput.vue:218    → editorRef.value.appendChild(document.createTextNode(beforeAt))
ChatInput.vue:226    → editorRef.value.appendChild(chip)
ChatInput.vue:229    → editorRef.value.appendChild(document.createTextNode('\u00A0' + afterCursor))
ChatInput.vue:298    → range.insertNode(document.createTextNode(text))
```

---

### **[Priority: High]**

---

* **Issue Name (ID):** Message Display Order Incorrect (BUG-003)
* **Category:** UI-UX / Rendering
* **Root Cause:**  
  In `App.vue` lines 32-41, the message template renders mentions and text separately in a fixed order:
  
  ```vue
  <template v-if="msg.mentions.length">
    <span v-for="mention in msg.mentions">@{{ mention.title }}</span>
  </template>
  <span>{{ getDisplayText(msg.text) }}</span>
  ```
  
  This renders ALL mentions first as a block, then ALL remaining text. The mentions array has no positional information (offset, index) to indicate where each mention appeared in the original message.
  
  Additionally, `getDisplayText()` (line 103-105) strips the `<< metadata >>` markers but doesn't preserve the mention's position—it just removes them entirely.

* **Linked To:** BUG-004 (both caused by loss of positional context)
* **Impact:** Messages read incorrectly. "Check @redis-master before deploying" displays as "@redis-master Check before deploying", fundamentally changing the meaning.

**Affected Code:**
```
App.vue:32-41        → Template renders mentions before text unconditionally
App.vue:103-105      → getDisplayText() strips markers without positional reconstruction
types.ts:1-11        → MentionItem lacks position/offset fields
```

---

* **Issue Name (ID):** Cursor Jumps to End After Mention Selection (BUG-004a)
* **Category:** UX / Functional
* **Root Cause:**  
  In `ChatInput.vue` line 234, after inserting a mention chip, `moveCursorToEnd()` is unconditionally called:
  
  ```typescript
  nextTick(() => {
    moveCursorToEnd(editorRef.value!)  // Line 234 - ALWAYS moves to end
    emit('update:modelValue', getTextContent())
  })
  ```
  
  The cursor should be positioned immediately after the newly inserted chip (and its trailing space), not at the absolute end of all content.

* **Linked To:** BUG-004b (same cursor positioning pattern)
* **Impact:** When inserting mentions mid-sentence, users must manually click to reposition cursor, breaking typing flow.

**Affected Code:**
```
ChatInput.vue:234    → moveCursorToEnd(editorRef.value!)
utils.ts:1-8         → moveCursorToEnd() always selects end of element
```

---

* **Issue Name (ID):** @ Button Inserts at End Instead of Cursor Position (BUG-004b)
* **Category:** UX / Functional
* **Root Cause:**  
  In `ChatInput.vue` lines 177-193, `triggerMention()` explicitly moves cursor to end before inserting @:
  
  ```typescript
  function triggerMention() {
    // ...
    if (editorRef.value) {
      editorRef.value.focus()
      moveCursorToEnd(editorRef.value)  // Line 186 - forces cursor to end
    }
    setTimeout(() => {
      openMentionAtCursor()  // Then inserts @ at "cursor" (which is now at end)
    }, 0)
  }
  ```
  
  The button should preserve the user's cursor position before they clicked, not reset it.

* **Linked To:** BUG-004a (same moveCursorToEnd pattern)
* **Impact:** Users cannot use the @ button to insert mentions in the middle of text. They must use keyboard @ instead.

**Affected Code:**
```
ChatInput.vue:186    → moveCursorToEnd(editorRef.value)
ChatInput.vue:190-192 → setTimeout delays insertion, cursor context lost
```

---

* **Issue Name (ID):** Potential XSS via Malicious Mention Metadata (BUG-005)
* **Category:** Security
* **Root Cause:**  
  Mention metadata flows through multiple trust boundaries:
  
  1. **Line 224:** `chip.dataset.mention = JSON.stringify(item.metadata)` - stores metadata as HTML attribute
  2. **Line 310:** `JSON.parse(el.getAttribute('data-mention'))` - parses it back
  3. **Line 334:** `el.getAttribute('data-mention')` - includes in serialized output
  
  If `mockData.ts` were replaced with data from an untrusted source (API, user input), malicious payloads could be injected. While `JSON.stringify` prevents direct HTML injection into the attribute, the metadata object is trusted implicitly throughout the pipeline.
  
  More critically, `getSerializedContent()` embeds raw metadata in the output text:
  ```typescript
  result += `<< ${el.getAttribute('data-mention')} >>`  // Line 334
  ```
  
  If this text is later rendered unsafely (e.g., with `v-html`), XSS is possible.

* **Linked To:** None
* **Impact:** Medium risk currently (data is hardcoded), but becomes Critical if data source changes to external API.

**Affected Code:**
```
ChatInput.vue:224    → chip.dataset.mention = JSON.stringify(item.metadata)
ChatInput.vue:310    → JSON.parse(el.getAttribute('data-mention'))
ChatInput.vue:334    → result += `<< ${el.getAttribute('data-mention')} >>`
```

---

* **Issue Name (ID):** Missing ARIA Attributes - Dropdown Not Accessible (BUG-006)
* **Category:** Accessibility / WCAG Compliance
* **Root Cause:**  
  `MentionPicker.vue` implements a custom dropdown/listbox but lacks required ARIA attributes:
  
  1. **Dropdown container** (line 6): Missing `role="listbox"`, `aria-label`
  2. **Mention items** (line 39-45): Missing `role="option"`, `aria-selected`
  3. **Group headers** (line 23): Missing `role="group"`, `aria-labelledby`
  4. **Active item tracking**: No `aria-activedescendant` on container
  
  In `ChatInput.vue`:
  5. **@ button** (line 18-30): Missing `aria-expanded`, `aria-haspopup="listbox"`
  6. **Editor div** (line 4-15): Missing `role="textbox"`, `aria-multiline="true"`

* **Linked To:** None
* **Impact:** Screen reader users cannot navigate or understand the mention picker. Fails WCAG 2.1 Level A compliance.

**Affected Code:**
```
MentionPicker.vue:6     → <div class="mention-dropdown"> (no role)
MentionPicker.vue:39-45 → <div class="mention-item"> (no role="option")
ChatInput.vue:18-30     → <button class="at-button"> (no aria-expanded)
ChatInput.vue:4-15      → <div class="chat-editor"> (no role="textbox")
```

---

### **[Priority: Medium]**

---

* **Issue Name (ID):** getCursorPosition() Incorrect with Mixed Content (BUG-007)
* **Category:** DOM Selection / State Integrity
* **Root Cause:**  
  In `ChatInput.vue` lines 256-265:
  
  ```typescript
  function getCursorPosition(): number {
    // ...
    preCaretRange.setEnd(range.startContainer, range.startOffset)
    return preCaretRange.toString().length  // Line 264 - text length only!
  }
  ```
  
  This returns the **text length**, not accounting for the DOM structure. When mention chips are present:
  - A chip with `@nginx-ingress` counts as 14 characters in text length
  - But in DOM terms, it's a single element
  
  This causes `mentionStartPosition` to be incorrectly calculated when chips exist before the cursor, leading to wrong text slicing in `handleMentionSelect()`.

* **Linked To:** BUG-001 (exacerbates the multi-mention issue)
* **Impact:** When inserting a second mention after an existing chip, the cursor position calculation is off, causing incorrect text extraction.

**Affected Code:**
```
ChatInput.vue:264    → return preCaretRange.toString().length
ChatInput.vue:200-201 → mentionSearchQuery uses this position
ChatInput.vue:210-212 → text slicing uses this position
```

---

* **Issue Name (ID):** Race Condition in triggerMention() (BUG-008)
* **Category:** State Integrity / Timing
* **Root Cause:**  
  `triggerMention()` uses `setTimeout(..., 0)` (lines 190-192) to defer `openMentionAtCursor()`:
  
  ```typescript
  setTimeout(() => {
    openMentionAtCursor()
  }, 0)
  ```
  
  This creates a race condition where:
  1. User clicks @ button
  2. Focus moves to editor, cursor moves to end
  3. User starts typing before setTimeout fires
  4. `openMentionAtCursor()` fires with corrupted state
  
  Additionally, rapid double-clicks can cause multiple pending timeouts.

* **Linked To:** None
* **Impact:** Intermittent bugs where mention picker opens at wrong position or with stale state.

**Affected Code:**
```
ChatInput.vue:190-192 → setTimeout(() => { openMentionAtCursor() }, 0)
```

---

* **Issue Name (ID):** External modelValue Updates Destroy Chips (BUG-009)
* **Category:** State Integrity / Vue Reactivity
* **Root Cause:**  
  The watcher on `modelValue` (lines 358-365) sets `textContent`:
  
  ```typescript
  watch(() => props.modelValue, (newVal) => {
    if (editorRef.value && getTextContent() !== newVal) {
      editorRef.value.textContent = newVal || ''  // Line 360 - destroys HTML!
      // ...
    }
  })
  ```
  
  If a parent component updates `modelValue`, all mention chips are destroyed and replaced with plain text.

* **Linked To:** BUG-002 (similar pattern of textContent misuse)
* **Impact:** Any attempt to implement controlled-component pattern (v-model) will break chips.

**Affected Code:**
```
ChatInput.vue:358-365 → watch() sets textContent
ChatInput.vue:352-356 → onMounted also uses textContent
```

---

* **Issue Name (ID):** handleEnter() May Select Wrong Item (BUG-010)
* **Category:** State Integrity / Logic Error
* **Root Cause:**  
  In `MentionPicker.vue` line 230:
  
  ```typescript
  const item = group?.items[activeItemIndex.value]
  ```
  
  This accesses `group.items` directly, but the UI displays `getVisibleItems(group)` which may be a slice (first 3 items when collapsed).
  
  If `activeItemIndex` is 2 (third visible item) in a collapsed group with 6 items, and then the group is expanded, pressing Enter could select the wrong item because indices don't align.

* **Linked To:** None
* **Impact:** Edge case where keyboard selection doesn't match visual highlight.

**Affected Code:**
```
MentionPicker.vue:230 → group?.items[activeItemIndex.value]
MentionPicker.vue:143-148 → getVisibleItems() returns slice
```

---

* **Issue Name (ID):** getCaretRect() Fallback Corrupts Selection (BUG-011)
* **Category:** DOM Selection / Edge Case
* **Root Cause:**  
  In `ChatInput.vue` lines 278-290, the fallback for empty range rects:
  
  ```typescript
  const span = document.createElement('span')
  span.textContent = '\u200B'
  range.insertNode(span)
  const rect = span.getBoundingClientRect()
  span.remove()
  
  selection.removeAllRanges()
  selection.addRange(range)  // Range is now invalid after DOM mutation
  ```
  
  After removing the span, the range object may be in an invalid state. Re-adding it can cause unexpected cursor jumps or errors.

* **Linked To:** None
* **Impact:** Intermittent visual glitches with dropdown positioning or cursor.

**Affected Code:**
```
ChatInput.vue:279-290 → Fallback path modifies DOM and reuses stale range
```

---

* **Issue Name (ID):** insertTextAtCursor() Doesn't Validate Context (BUG-012)
* **Category:** DOM Selection / Edge Case
* **Root Cause:**  
  `insertTextAtCursor()` (lines 292-302) operates on `window.getSelection()` without verifying the selection is within `editorRef`:
  
  ```typescript
  function insertTextAtCursor(text: string) {
    const selection = window.getSelection()
    if (!selection || !selection.rangeCount) return
    // No check: is selection inside editorRef?
    const range = selection.getRangeAt(0)
    range.deleteContents()
    range.insertNode(document.createTextNode(text))
    // ...
  }
  ```
  
  If focus is in another element (e.g., the @ button), text could be inserted in the wrong place.

* **Linked To:** BUG-008 (race condition can cause wrong focus state)
* **Impact:** Edge case where @ character appears in unexpected DOM location.

**Affected Code:**
```
ChatInput.vue:292-302 → insertTextAtCursor() lacks containment check
```

---

## Bug Correlation Matrix

| Bug ID   | Linked Bugs | Root Code Location |
|----------|-------------|-------------------|
| BUG-001  | BUG-002, BUG-007 | `handleMentionSelect()` innerHTML pattern |
| BUG-002  | BUG-001, BUG-009 | Direct DOM manipulation bypassing undo |
| BUG-003  | BUG-004a/b | Lack of positional metadata |
| BUG-004a | BUG-004b | `moveCursorToEnd()` usage |
| BUG-004b | BUG-004a | `triggerMention()` cursor reset |
| BUG-005  | — | Trust boundary crossing |
| BUG-006  | — | Missing ARIA implementation |
| BUG-007  | BUG-001 | Text-based position calculation |
| BUG-008  | BUG-012 | setTimeout race condition |
| BUG-009  | BUG-002 | textContent assignment pattern |
| BUG-010  | — | Index/visibility mismatch |
| BUG-011  | — | Range mutation in fallback |
| BUG-012  | BUG-008 | No selection containment check |

---

## Final Summary: Core Failure Point

### 🎯 The Single Most Problematic Piece of Logic

**Function:** `handleMentionSelect()` in `ChatInput.vue` (lines 204-237)

**Why this is the Core Failure Point:**

This function embodies a fundamental architectural mistake: treating a **rich content editor as a plain text field**. 

The pattern of:
1. Extract content as plain text (`getTextContent()`)
2. Destroy the DOM (`innerHTML = ''`)
3. Rebuild with string concatenation

...is incompatible with:
- **Multiple structured elements** (chips) → Causes BUG-001
- **Browser undo stack** → Causes BUG-002
- **Accurate cursor positioning** → Exacerbates BUG-004a

### Recommended Refactor

Instead of destructive rebuild, use **surgical DOM manipulation**:

```typescript
function handleMentionSelect(item: MentionItem) {
  if (!editorRef.value) return
  
  const selection = window.getSelection()
  if (!selection?.rangeCount) return
  
  // 1. Create range from @ position to current cursor
  const range = selection.getRangeAt(0)
  
  // 2. Delete only the @ and search text (preserve everything else)
  // Use TreeWalker or manual node traversal to find @ start
  
  // 3. Insert chip at that exact position using range.insertNode()
  const chip = createMentionChip(item)
  range.insertNode(chip)
  
  // 4. Insert space and collapse cursor AFTER chip, not at end
  const space = document.createTextNode('\u00A0')
  chip.after(space)
  range.setStartAfter(space)
  range.collapse(true)
  
  // 5. Use execCommand or InputEvent to maintain undo stack
  // (or implement custom undo stack if needed)
}
```

This single refactor would resolve **BUG-001**, **BUG-002**, and improve **BUG-004a**—33% of all issues from one function fix.

---

## Appendix: Files Analyzed

| File | Lines | Issues Found |
|------|-------|--------------|
| `ChatInput.vue` | 485 | 9 issues |
| `MentionPicker.vue` | 395 | 2 issues |
| `App.vue` | 247 | 1 issue |
| `utils.ts` | 8 | 0 direct issues (used by others) |
| `mockData.ts` | 197 | 0 issues |
| `types.ts` | 16 | 0 direct issues (missing fields noted) |

---

*End of Audit Report*


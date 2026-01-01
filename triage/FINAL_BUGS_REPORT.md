# Technical Audit Report: Vue 3 Chat App with @Mention Mechanism

**Audit Date:** January 1, 2026  
**Scope:** `ChatInput.vue`, `MentionPicker.vue`, `App.vue`, `utils.ts`, `mockData.ts`, `types.ts`

---

## Executive Summary

This audit identified **15 bugs** across the codebase. The most critical issues stem from a **"Destructive Rebuild Pattern"** in the `handleMentionSelect()` function, which clears and reconstructs the entire editor DOM instead of performing surgical insertions. This single architectural flaw is responsible for **5 linked bugs**.

---

## Bug Correlation: Linked Issues by Root Cause

| Cluster | Root Cause | Linked Bug IDs |
|---------|-----------|----------------|
| **Cluster A** | Destructive DOM Rebuild (`handleMentionSelect`) | M1, M3, M4, H9, H13 |
| **Cluster B** | Cursor/Position Tracking Fragility | M3b, H6, H7, H10, H11 |
| **Cluster C** | Rich Content vs Plain Text Mismatch | M2, M4, H12, H13 |
| **Cluster D** | Missing Accessibility Implementation | H3, H4, H5 |

---

## Complete Bug List (Sorted by Priority)

---

### **[Priority: Critical]**

---

#### **M4: Multiple Mentions - Only Last One Retained**

* **Category:** Functional
* **File:** `ChatInput.vue`
* **Lines:** 209, 215, 252-254
* **Root Cause:**  
  The `handleMentionSelect()` function retrieves editor content via `getTextContent()`, which uses `.textContent` and returns **plain text only** (line 252-254). This strips all HTML including existing `<span class="mention-chip">` elements.  
  
  Subsequently, `editorRef.value.innerHTML = ''` (line 215) destroys the entire editor DOM. When content is rebuilt, only the **newly selected mention** is added as a chip element—all previous mentions become plain text.

  ```javascript
  // Line 209: Loses all HTML structure
  const text = getTextContent() // Returns "Hello @Alice" not "<span>@Alice</span>"
  
  // Line 215: Destroys existing chips
  editorRef.value.innerHTML = ''
  ```

* **Linked To:** M1, H13, Cluster A, Cluster C
* **Impact:** **Core functionality broken.** Users cannot mention multiple entities in a message. The mention feature is fundamentally unusable for its intended purpose (referencing multiple K8s resources).
* **Evidence:** The `mentions` array in send payload contains only the last selected mention despite multiple being selected.

---

#### **M1: No Undo Functionality (Ctrl+Z/Cmd+Z)**

* **Category:** Functional, Accessibility
* **File:** `ChatInput.vue`
* **Lines:** 215, 217-229, 278-289
* **Root Cause:**  
  Browser undo/redo relies on changes made via `document.execCommand()` or user input events. The `handleMentionSelect()` function bypasses this by:
  
  1. **Line 215:** Setting `innerHTML = ''` programmatically
  2. **Lines 217-229:** Rebuilding DOM via `appendChild()` calls
  3. **Lines 278-289:** `getCaretRect()` inserts/removes a temporary span, corrupting the undo stack even during read operations

  These programmatic DOM manipulations have no entry in the browser's undo history.

* **Linked To:** M4, H9, Cluster A
* **Impact:** **Major UX regression.** Developers expect undo to work in any text input. This breaks a fundamental interaction pattern and forces users to retype content after mistakes.

---

### **[Priority: Highest]**

---

#### **M2: Message Display Order Wrong ("@tag before after" instead of "before @tag after")**

* **Category:** UI/UX, Data Integrity
* **File:** `App.vue`
* **Lines:** 32-42
* **Root Cause:**  
  The template renders mentions and text as **separate, sequential blocks** rather than interleaved:
  
  ```vue
  <!-- Lines 32-42: Mentions rendered FIRST, then text -->
  <template v-if="msg.mentions.length">
    <span v-for="mention in msg.mentions">@{{ mention.title }}</span>
  </template>
  <span>{{ getDisplayText(msg.text) }}</span>
  ```
  
  The `MentionItem` type (types.ts) lacks positional information (e.g., `startIndex`, `endIndex`). Without position data, there's no way to reconstruct the original message order.

* **Linked To:** Cluster C (data model mismatch)
* **Impact:** **Message integrity compromised.** Displayed messages don't match user intent, breaking communication clarity. In a K8s context, "check @pod-x before @pod-y fails" vs "@pod-x @pod-y check before fails" have different meanings.

---

#### **M3: Cursor Jumps to End After Mid-Text Mention Insertion**

* **Category:** UI/UX, Functional
* **File:** `ChatInput.vue`
* **Lines:** 186, 234
* **Root Cause:**  
  Two code paths unconditionally force cursor to end:
  
  1. **Line 234** in `handleMentionSelect()`:
     ```javascript
     nextTick(() => {
       moveCursorToEnd(editorRef.value!) // Always moves to end
     })
     ```
  
  2. **Line 186** in `triggerMention()` (@ button click):
     ```javascript
     moveCursorToEnd(editorRef.value) // Discards original position
     ```
  
  Neither path preserves or restores the original cursor position after insertion.

* **Linked To:** M3b, Cluster A, Cluster B
* **Impact:** **UX disruption.** Users editing mid-sentence must manually reposition cursor after each mention, breaking typing flow.

---

#### **M3b: @ Button Inserts at End Instead of Cursor Position**

* **Category:** UI/UX, Functional
* **File:** `ChatInput.vue`
* **Lines:** 184-192
* **Root Cause:**  
  ```javascript
  function triggerMention() {
    if (editorRef.value) {
      editorRef.value.focus()
      moveCursorToEnd(editorRef.value) // Line 186: Discards cursor position
    }
    setTimeout(() => {
      openMentionAtCursor() // Line 191: @ inserted at END
    }, 0)
  }
  ```
  
  When clicking the @ button, the code calls `moveCursorToEnd()` before opening the mention picker, destroying the user's intended insertion point.

* **Linked To:** M3, H7, Cluster B
* **Impact:** Inconsistent behavior between typing `@` (inserts at cursor) and clicking @ button (inserts at end). Users cannot use the button for mid-text mentions.

---

#### **H13: Watch Handler Destroys Mention Chips**

* **Category:** State Integrity, Data Loss
* **File:** `ChatInput.vue`
* **Lines:** 358-365
* **Root Cause:**  
  ```javascript
  watch(() => props.modelValue, (newVal) => {
    if (editorRef.value && getTextContent() !== newVal) {
      editorRef.value.textContent = newVal || '' // Destroys ALL HTML
    }
  })
  ```
  
  Setting `.textContent` strips all HTML elements. If the parent component ever updates `modelValue`, all mention chips are converted to plain text.

* **Linked To:** M4, Cluster A, Cluster C
* **Impact:** **Silent data loss.** Any parent-driven state sync destroys rich content. The two-way binding is incompatible with the contenteditable rich text model.

---

### **[Priority: High]**

---

#### **H6: mentionStartPosition Becomes Stale/Invalid**

* **Category:** State Integrity
* **File:** `ChatInput.vue`
* **Lines:** 168-170, 200-201, 210-212
* **Root Cause:**  
  ```javascript
  // Line 169: Position captured once
  mentionStartPosition.value = getCursorPosition()
  
  // Line 200-201: Used later without validation
  const searchText = text.slice(mentionStartPosition.value, cursorPos)
  
  // Line 210-212: Used for text slicing
  const atPosition = mentionStartPosition.value - 1
  const beforeAt = text.slice(0, Math.max(0, atPosition))
  ```
  
  If the user edits text **before** the `@` while the picker is open (e.g., deletes characters), `mentionStartPosition` no longer points to the correct location. This causes incorrect slicing in `handleMentionSelect()`.

* **Linked To:** Cluster B
* **Impact:** **State corruption.** Mention insertion can corrupt surrounding text, inserting chips at wrong positions or losing content.

---

#### **H9: getCaretRect() Causes DOM Mutation Side Effects**

* **Category:** State Integrity, Undo Corruption
* **File:** `ChatInput.vue`
* **Lines:** 278-289
* **Root Cause:**  
  ```javascript
  // Fallback: create a temporary span to get position
  const span = document.createElement('span')
  span.textContent = '\u200B'
  range.insertNode(span)        // Mutates DOM during "read" operation
  const rect = span.getBoundingClientRect()
  span.remove()                 // Mutates again
  
  selection.removeAllRanges()   // Modifies selection state
  selection.addRange(range)
  ```
  
  This "getter" function performs **write operations**: inserting a span, removing it, and modifying the selection. This corrupts the browser's undo stack and can trigger `input` events.

* **Linked To:** M1, Cluster A
* **Impact:** Corrupts undo history even when simply positioning the dropdown. May cause subtle flickering or event cascades.

---

#### **H7: Race Condition in triggerMention**

* **Category:** State Integrity, Edge Case
* **File:** `ChatInput.vue`
* **Lines:** 190-192
* **Root Cause:**  
  ```javascript
  setTimeout(() => {
    openMentionAtCursor()
  }, 0)
  ```
  
  Zero-delay timeout defers execution to next event loop tick. If user types rapidly between button click and timeout execution, the cursor position captured in `openMentionAtCursor()` may not match user intent.

* **Linked To:** M3b, Cluster B
* **Impact:** **Edge case unreliability.** Fast interactions may cause @ to appear at unexpected positions.

---

#### **H8: Dropdown Position Not Updated on Scroll/Resize**

* **Category:** UI/UX
* **File:** `MentionPicker.vue`
* **Lines:** 106-114, 172-173
* **Root Cause:**  
  ```javascript
  const dropdownStyle = computed(() => {
    return {
      top: `${props.anchorRect.top - dropdownHeight - 8}px`,
      left: `${props.anchorRect.left}px`
    }
  })
  ```
  
  `anchorRect` is captured once when the picker opens (line 173 in ChatInput.vue). The computed style uses this stale value. No scroll/resize event listeners update the position.

* **Linked To:** None
* **Impact:** **UX degradation.** Dropdown detaches from anchor point on scroll, appearing to float incorrectly.

---

### **[Priority: Medium]**

---

#### **H3: Missing ARIA Roles on MentionPicker**

* **Category:** Accessibility
* **File:** `MentionPicker.vue`
* **Lines:** 3-8, 38-45
* **Root Cause:**  
  The dropdown lacks required ARIA attributes:
  - No `role="listbox"` on container
  - No `role="option"` on items
  - No `aria-activedescendant` to indicate selection
  - No `aria-label` for context
  - No `id` attributes for items

* **Linked To:** H4, H5, Cluster D
* **Impact:** **WCAG 4.1.2 violation.** Screen reader users cannot use the mention picker. Component is invisible to assistive technology.

---

#### **H10: getCursorPosition() Fails When Selection Outside Editor**

* **Category:** Edge Case, DOM Safety
* **File:** `ChatInput.vue`
* **Lines:** 256-264
* **Root Cause:**  
  ```javascript
  function getCursorPosition(): number {
    const range = selection.getRangeAt(0)
    preCaretRange.setEnd(range.startContainer, range.startOffset) // May throw
    return preCaretRange.toString().length
  }
  ```
  
  No check that `range.startContainer` is a descendant of `editorRef.value`. If selection is outside the editor, `setEnd()` may throw or return nonsensical values.

* **Linked To:** H11, Cluster B
* **Impact:** **Edge case crashes.** Can throw exceptions if focus is elsewhere when mention-related functions execute.

---

#### **H11: insertTextAtCursor Operates on Global Selection**

* **Category:** Edge Case, DOM Safety
* **File:** `ChatInput.vue`
* **Lines:** 292-302
* **Root Cause:**  
  ```javascript
  function insertTextAtCursor(text: string) {
    const selection = window.getSelection()
    const range = selection.getRangeAt(0)
    range.insertNode(document.createTextNode(text)) // Inserts at GLOBAL selection
  }
  ```
  
  No verification that selection is within the editor element. Text could be inserted into unrelated page elements.

* **Linked To:** H10, Cluster B
* **Impact:** **Potential DOM corruption.** Could insert text in wrong element if focus state is unexpected.

---

#### **H14: handleEnter May Select Wrong Item After Group Expansion**

* **Category:** Edge Case, Functional
* **File:** `MentionPicker.vue`
* **Lines:** 229-234
* **Root Cause:**  
  ```javascript
  const group = filteredGroups.value[activeGroupIndex.value]
  const item = group?.items[activeItemIndex.value] // Uses full items array
  ```
  
  When a group is collapsed, only 3 items are visible, but `activeItemIndex` can exceed 2 if user navigated before collapse. The code accesses `group.items[activeItemIndex]` which is the **full** array, not visible items, potentially selecting a hidden item.

* **Linked To:** None
* **Impact:** **Edge case wrong selection.** Pressing Enter may select an item the user cannot see.

---

### **[Priority: Low]**

---

#### **H4: No Visible Focus Indicator on Dropdown Items**

* **Category:** Accessibility
* **File:** `MentionPicker.vue`
* **Lines:** 360-363
* **Root Cause:**  
  ```css
  .mention-item:hover,
  .mention-item.active {
    background: #f1f5f9; /* Only background change */
  }
  ```
  
  No outline or border added. The subtle background change may be insufficient for users with visual impairments.

* **Linked To:** H3, Cluster D
* **Impact:** **WCAG 2.4.7 partial violation.** Keyboard focus not clearly visible.

---

#### **H5: No Screen Reader Announcements for Search Results**

* **Category:** Accessibility
* **File:** `MentionPicker.vue`
* **Lines:** 9-11
* **Root Cause:**  
  The header showing match count is not in an `aria-live` region:
  ```vue
  <div class="dropdown-header">
    {{ matchesCount }} matches on demo-cluster
  </div>
  ```
  
  When results update, screen readers don't announce the change.

* **Linked To:** H3, Cluster D
* **Impact:** **A11y gap.** Screen reader users don't know when results update.

---

#### **H12: isEditorEmpty Ignores Semantic Content**

* **Category:** Logic, Edge Case
* **File:** `ChatInput.vue`
* **Lines:** 86-89
* **Root Cause:**  
  ```javascript
  const isEditorEmpty = computed(() => {
    const text = editorRef.value?.textContent?.trim() || ''
    return text.length === 0
  })
  ```
  
  Uses `textContent` which includes mention chip text (e.g., "@nginx-ingress"). An editor with only a chip would show as non-empty (text = "@nginx-ingress"), which is correct. However, the logic is inconsistent with how `getTextContent()` is used elsewhere.

* **Linked To:** Cluster C
* **Impact:** **Minor inconsistency.** Behavior is currently correct but relies on different logic than other text operations.

---

## Core Failure Point

### The `handleMentionSelect()` Function (ChatInput.vue:204-237)

This single function is the **epicenter** of the application's bugs. Its "destructive rebuild" pattern—clearing `innerHTML` and reconstructing from plain text—violates fundamental principles of rich text editing:

```javascript
function handleMentionSelect(item: MentionItem) {
  // ❌ Reads plain text, losing all HTML structure
  const text = getTextContent()
  
  // ❌ Destroys entire DOM, killing undo history
  editorRef.value.innerHTML = ''
  
  // ❌ Rebuilds only with NEW chip, losing previous ones
  editorRef.value.appendChild(document.createTextNode(beforeAt))
  editorRef.value.appendChild(chip)
  
  // ❌ Moves cursor to end unconditionally
  moveCursorToEnd(editorRef.value!)
}
```

**Fixing this function would resolve:**
- M1 (Undo broken)
- M3 (Cursor jumps)
- M4 (Multiple mentions lost)
- H9 (DOM mutation side effects - indirectly)
- H13 (State mismatch - partially)

### Recommended Refactor

Replace the destructive rebuild with **surgical DOM insertion**:

1. Save cursor position as Range
2. Find the `@` TextNode and split it
3. Insert chip element between split text nodes
4. Restore cursor position after the chip
5. Use `document.execCommand('insertHTML', ...)` or preserve range for undo support

---

## Summary Statistics

| Priority | Count |
|----------|-------|
| Critical | 2 |
| Highest | 4 |
| High | 4 |
| Medium | 4 |
| Low | 3 |
| **Total** | **17** (15 unique, 2 sub-issues) |

| Category | Count |
|----------|-------|
| Functional | 7 |
| State Integrity | 4 |
| Accessibility | 4 |
| UI/UX | 5 |
| Edge Case | 5 |
| Security | 0 |

---

## Appendix: File-by-File Summary

| File | Bug Count | Critical Issues |
|------|-----------|-----------------|
| `ChatInput.vue` | 12 | M1, M3, M4, H6, H7, H9, H10, H11, H13 |
| `MentionPicker.vue` | 4 | H3, H4, H5, H8, H14 |
| `App.vue` | 1 | M2 |
| `utils.ts` | 0 | - |
| `types.ts` | 0 | (Missing position fields contributes to M2) |
| `mockData.ts` | 0 | - |


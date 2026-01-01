# Technical Audit: Vue 3 Chat Application

## 1. Classification & Correlation

### [Priority: Critical]
* **Issue Name (ID):** Mention State Destructive Re-render (Bug-001)
* **Category:** Functional / State Integrity
* **Root Cause:** In `ChatInput.vue`, the `handleMentionSelect` function calls `getTextContent()` which retrieves the `textContent` of the editor (stripping all HTML tags). It then clears `innerHTML` and reconstructs the content using this plain text string and the new mention chip. This process converts any *previously* existing mention chips (which are HTML elements) back into plain text.
* **Linked To:** Manual Bug #4 (Single mention selection), Manual Bug #1 (No undo)
* **Impact:** Users cannot tag multiple entities. It fundamentally breaks the core "mention" feature. It also creates a data loss scenario where semantic data (metadata in `data-mention`) is destroyed for all but the most recent mention.

### [Priority: High]
* **Issue Name (ID):** DOM-Based Undo History Destruction (Bug-002)
* **Category:** Functional / Accessibility
* **Root Cause:** The `handleMentionSelect` function manually resets `editorRef.value.innerHTML = ''`. This "hard reset" of the DOM content clears the browser's native undo/redo history stack for the `contenteditable` element.
* **Linked To:** Manual Bug #1 (No undo functionality)
* **Impact:** Users expect `Ctrl+Z` to work in text editors. Breaking this leads to significant frustration and data loss if a user makes a mistake.

### [Priority: High]
* **Issue Name (ID):** Mention Rendering Order Mismatch (Bug-003)
* **Category:** UI-UX / Appearance
* **Root Cause:** In `App.vue`, the message display logic iterates over `msg.mentions` and renders them *before* the message text.
    ```html
    <!-- App.vue:32-41 -->
    <template v-if="msg.mentions.length">
      <span ... v-for="mention in msg.mentions">...</span>
    </template>
    <span>{{ getDisplayText(msg.text) }}</span>
    ```
    This separates the mentions from their natural position in the text flow.
* **Linked To:** Manual Bug #2 (Message content ordering)
* **Impact:** The displayed message does not reflect the user's intent or the sentence structure, making messages hard to read or nonsensical.

### [Priority: High]
* **Issue Name (ID):** Forced Cursor Displacement (Bug-004)
* **Category:** UX / Functionality
* **Root Cause:** The code explicitly forces the cursor to the end of the input in multiple places using `moveCursorToEnd`:
    1. In `handleMentionSelect` (via `nextTick`).
    2. In `triggerMention` (when clicking the @ button).
* **Linked To:** Manual Bug #3 (Cursor jumps to end)
* **Impact:** Prevents editing in the middle of a sentence. Users cannot correct typos or add mentions in previously typed text without losing their place.

### [Priority: Medium]
* **Issue Name (ID):** Inaccessible Mention Picker (Bug-005)
* **Category:** Accessibility
* **Root Cause:** The `MentionPicker.vue` component lacks necessary ARIA roles and states.
    *   The input field has no `aria-expanded`, `aria-haspopup`, or `aria-controls`.
    *   The dropdown does not use `role="listbox"`.
    *   Items do not use `role="option"` or `aria-selected`.
    *   Focus management is purely visual (using `active` class) rather than semantic (`aria-activedescendant`).
* **Linked To:** N/A (Hidden Issue)
* **Impact:** Screen reader users will not know the mention picker has appeared, nor can they navigate it or understand what is selected.

### [Priority: Low]
* **Issue Name (ID):** Potential XSS via Data Attribute Injection (Bug-006)
* **Category:** Security
* **Root Cause:** `extractMentions` parses JSON from `data-mention` attributes. While not currently exploited because values are rendered safely in `App.vue` (using `{{ }}`), relying on client-side DOM attributes as the source of truth for complex objects allows for potential tampering if `contenteditable` sanitization is bypassed.
* **Linked To:** N/A (Hidden Issue)
* **Impact:** Low risk in current state, but bad practice. The "source of truth" should ideally be a JavaScript state, not the DOM.

## 2. Core Failure Point

The **Core Failure Point** is the **Destructive DOM State Management Strategy** in `ChatInput.vue`.

Instead of manipulating the `Range` or `Selection` objects to insert a node at the cursor position (which preserves surrounding HTML and the undo stack), the application treats the editor as a plain text string (`textContent`), manipulates that string, and then completely overwrites the DOM (`innerHTML`).

**Why this is the core failure:**
1.  **It causes Bug #4:** Converting to string destroys existing chips.
2.  **It causes Bug #1:** Overwriting `innerHTML` destroys undo history.
3.  **It complicates Bug #3:** Because the DOM is rebuilt, restoring the cursor to the "correct" position is hard, leading to the lazy solution of "move to end".

**Recommended Fix:** Refactor `handleMentionSelect` to use standard DOM Range API methods (`range.deleteContents()`, `range.insertNode()`) to insert the chip element directly at the cursor position without touching the rest of the editor's content.



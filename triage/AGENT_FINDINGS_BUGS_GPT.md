**[Priority: Critical / Highest]**
* **Issue Name (BUG-01):** Multi-mention overwritten
* **Category:** Functional
* **Root Cause:** `handleMentionSelect` rebuilds the editor from plain text, replacing prior mention chips with raw text so only the latest selection retains `data-mention` metadata.
* **Linked To:** BUG-02, BUG-03
* **Impact:** Users cannot send multiple mentions; earlier mentions disappear from the emitted `mentions` array and are downgraded to plain text.

**[Priority: High]**
* **Issue Name (BUG-02):** Caret jumps to end after mention insert
* **Category:** Functional
* **Root Cause:** After inserting a mention, the editor forcibly calls `moveCursorToEnd`, and the “@” button also moves the cursor to the end before opening the picker.
* **Linked To:** BUG-01
* **Impact:** Mid-sentence mention insertion breaks the typing flow; mentions land at the tail instead of the intended cursor position.

* **Issue Name (BUG-03):** Undo key inert after mention insert
* **Category:** Functional
* **Root Cause:** Mention insertion clears and rebuilds `innerHTML`, producing programmatic DOM writes that bypass the browser undo stack while no custom undo handling is provided.
* **Linked To:** BUG-01
* **Impact:** Cmd/Ctrl+Z cannot revert a mention insertion, violating basic editor expectations.

* **Issue Name (BUG-04):** Mentions render before message text
* **Category:** UI-UX
* **Root Cause:** In `App.vue` the mention tags are rendered ahead of the message body, reversing the natural reading order.
* **Linked To:** —
* **Impact:** Messages read incorrectly (e.g., “@tag before  after”), hurting clarity.

**[Priority: Medium]**
* **Issue Name (BUG-05):** Controls lack accessible labels
* **Category:** Accessibility
* **Root Cause:** Icon-only buttons (send), the contenteditable editor, and the mention dropdown lack aria labels/roles, leaving them unnamed and non-semantic for assistive tech.
* **Linked To:** —
* **Impact:** Screen readers cannot announce or operate core actions, blocking keyboard-only/AT users.

* **Issue Name (BUG-06):** Raw metadata injected into outgoing text
* **Category:** Security
* **Root Cause:** Serialization writes unescaped `data-mention` JSON directly into the message text (`<< ... >>`), so untrusted metadata could leak or be rendered unsafely downstream.
* **Linked To:** BUG-07
* **Impact:** Potential data leakage or injection if backend renders the raw text; mention payload may expose internal object details.

* **Issue Name (BUG-07):** Mention context lost on send
* **Category:** State Integrity
* **Root Cause:** `extractMentions` discards the original `description` for each selected mention, emitting empty descriptions alongside metadata.
* **Linked To:** BUG-01, BUG-06
* **Impact:** Downstream systems lose the human-readable context of mentions, weakening disambiguation and display fidelity.

* **Issue Name (BUG-08):** Mention dropdown can render off-screen
* **Category:** UI-UX
* **Root Cause:** Dropdown positioning always lifts the menu above the caret without viewport bounds checks, yielding negative `top` when the caret is near the top of the viewport.
* **Linked To:** —
* **Impact:** The picker can appear partially or fully outside the viewport, making selection impossible in edge positions.


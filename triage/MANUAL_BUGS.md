1. No undo functionality in the text editor (chat).
   * Category: [Accessibility, Functionality, Bug]
   * Priority: High
   * Reproduction Steps:
     1. Focus on the text input area.
     2. Type '@' and select a mention.
     3. Press Ctrl+Z (Windows/Linux) or Cmd+Z (Mac).
   * Expected: Pressing Ctrl+Z or Cmd+Z performs an undo action, cancel the last mention insertion.
   * Actual: Pressing Ctrl+Z or Cmd+Z does not undo the last mention insertion.
   * Information:
     * Prioritized as high impact due to common user expectation for undo functionality in text editors (assuming the users of this chatbot are developers/technical users).
2. In the user "message-content" div element: Sending a message like "before @tag after" appears element as "@tag before  after".
   * Category: [UX, Appearance, Bug]
   * Priority: High
   * Expected: "before @tag after"
   * Actual: "@tag before  after"
   * Information:
     * It disrupts the natural reading order of the message.
     * Prioritized as high impact since it affects message clarity and user experience.
3. If the user type "before after" and then move the cursor to between "before" and "after" to insert a mention, he has 2 options:
   1. Type "@" to trigger the mention picker, select a mention. the mention is inserted correctly, but the cursor jumps to the end of the text.
      * Category: [UX, Functionality, Bug]
      * Priority: High
      * Actual: "before @<MENTION> after<CURSOR>"
      * Expected: "before @<MENTION><CURSOR> after"
      * Information:
        * This unexpected cursor movement can disrupt the user's typing flow.
        * Prioritized as high impact since it may lead to user frustration.
   2. Click on the "@" (Add Context) button in the mention picker - The "@" and the cursor are both inserted at the end of the text.
      * Category: [UX, Functionality, Bug]
      * Priority: High
      * Actual: "before after@<CURSOR>"
      * Expected: "before @<CURSOR> after"
      * Information:
        * This inconsistency in behavior can confuse users about how mentions are inserted based on their method of selection.
        * Prioritized as high impact since it may lead to user frustration and errors in message composition.
4. Selecting more than one mention from the mention picker results in only the last selected mention is selected.
   * Category: [Functionality, Bug]
   * Priority: Highest
   * Reproduction Steps:
     1. Type '@' to trigger the mention picker.
     2. Select a mention from the list.
     3. Without sending the message, type '@' again to trigger the mention picker.
     4. Select another mention from the list.
   * Expected: Both of the selected mentions are inserted into the text input area as "chips".
   * Actual: Only the last selected mention is a "chip" (selected), the previous mention turns back to plain text.
   * Information:
     * This limits the user's ability to reference multiple entities in a single message.
     * Prioritized as highest impact since users may need to mention multiple entities in their messages.
     * Logging the payload of the `send` output of `ChatInput.vue` (by adding console log in `App.vue`.`handleSend(payload: { text: string; mentions: MentionItem[] })`) shows that:
       * The `mentions` array contains only the last selected mention, indicating that previous mentions are not being retained and it is not just a rendering issue.
       * This bug significantly impacts the core functionality of the mention feature, making it a critical issue to address.
       * The `text` property includes all mentions as plain text (e.g., "Hello @Alice and @Bob"), but only the last mention is represented in the `mentions` array, and it represents as an object (`MentionItem.metadata`) wrapping with '<<' and '>>':
         * Example: ```"@nginx-ingress << {\"type\":\"service\",\"namespace\":\"default\",\"kind\":\"Deployment\",\"name\":\"api-gateway\"} >>"```


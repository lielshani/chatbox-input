<template>
  <div class="chat-input-container">
    <div class="input-wrapper">
      <div
        ref="editorRef"
        :contenteditable="!disabled"
        class="chat-editor"
        :class="{ disabled }"
        :data-placeholder="placeholder"
        @input="handleInput"
        @keydown="handleKeydown"
        @focus="handleFocus"
        @blur="handleBlur"
        @paste="handlePaste"
      />

      <div class="input-actions">
        <button
          ref="atButtonRef"
          type="button"
          class="at-button"
          :class="{ active: showMention }"
          :disabled="disabled"
          @mousedown.prevent="triggerMention"
          title="Add context (@)"
        >
          <svg viewBox="0 0 24 24" width="12" height="12">
            <path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10h5v-2h-5c-4.34 0-8-3.66-8-8s3.66-8 8-8 8 3.66 8 8v1.43c0 .79-.71 1.57-1.5 1.57s-1.5-.78-1.5-1.57V12c0-2.76-2.24-5-5-5s-5 2.24-5 5 2.24 5 5 5c1.38 0 2.64-.56 3.54-1.47.65.89 1.77 1.47 2.96 1.47 1.97 0 3.5-1.6 3.5-3.57V12c0-5.52-4.48-10-10-10zm0 13c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z"/>
          </svg>
        </button>

        <button
          type="button"
          class="send-button"
          :disabled="disabled || isEditorEmpty"
          @click="handleSend"
        >
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path fill="currentColor" d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
          </svg>
        </button>
      </div>
    </div>

    <MentionPicker
      :show="showMention"
      :groups="mentionGroups"
      :search-query="mentionSearchQuery"
      :anchor-rect="mentionAnchorRect"
      @select="handleMentionSelect"
      @close="closeMention"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted, watch } from 'vue'
import MentionPicker from './MentionPicker.vue'
import { moveCursorToEnd } from '../utils'
import type { MentionGroup, MentionItem } from '../types'

const props = withDefaults(defineProps<{
  modelValue?: string
  placeholder?: string
  disabled?: boolean
  mentionGroups: MentionGroup[]
}>(), {
  modelValue: '',
  placeholder: 'Ask a question...',
  disabled: false
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'send', payload: { text: string; mentions: MentionItem[] }): void
}>()

const editorRef = ref<HTMLElement>()
const atButtonRef = ref<HTMLElement>()

const showMention = ref(false)
const mentionSearchQuery = ref('')
const mentionAnchorRect = ref<DOMRect | null>(null)
const mentionStartPosition = ref(0)

const isEditorEmpty = computed(() => {
  const text = editorRef.value?.textContent?.trim() || ''
  return text.length === 0
})

function handleInput() {
  const text = getTextContent()
  emit('update:modelValue', text)

  if (showMention.value) {
    updateMentionSearch()
  }
}

function handleKeydown(event: KeyboardEvent) {
  // Handle @ key to trigger mention
  if (event.key === '@' && !showMention.value) {
    event.preventDefault()
    openMentionAtCursor()
    return
  }

  // When mention picker is open, let it handle navigation
  if (showMention.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter') {
      // MentionPicker handles these via window listener
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      closeMention()
      return
    }

    if (event.key === 'Backspace') {
      // Check if we should close the picker
      nextTick(() => {
        if (mentionSearchQuery.value === '' && getCursorPosition() <= mentionStartPosition.value) {
          closeMention()
        }
      })
    }

    return
  }

  // Submit on Enter (without Shift)
  if (event.key === 'Enter' && !event.shiftKey) {
    const text = getTextContent().trim()
    if (text) {
      event.preventDefault()
      handleSend()
    }
  }
}

function handleFocus() {
  // Nothing special needed
}

function handleBlur() {
  // Don't close mention on blur - click outside handler manages this
}

function handlePaste(event: ClipboardEvent) {
  event.preventDefault()
  const text = event.clipboardData?.getData('text/plain') || ''
  insertTextAtCursor(text)
  emit('update:modelValue', getTextContent())
}

function closeMention() {
  showMention.value = false
  mentionSearchQuery.value = ''
  editorRef.value?.focus()
}

function openMentionAtCursor() {
  // Insert @ at current cursor position
  insertTextAtCursor('@')

  // Store position after @ for tracking search text
  mentionStartPosition.value = getCursorPosition()
  mentionSearchQuery.value = ''

  // Position dropdown near the @
  mentionAnchorRect.value = getCaretRect() || editorRef.value?.getBoundingClientRect() || null
  showMention.value = true
}

function triggerMention() {
  if (showMention.value) {
    closeMention()
    return
  }

  // Focus editor and ensure cursor is at end
  if (editorRef.value) {
    editorRef.value.focus()
    moveCursorToEnd(editorRef.value)
  }

  // Small delay to ensure focus and cursor are set
  setTimeout(() => {
    openMentionAtCursor()
  }, 0)
}

function updateMentionSearch() {
  const text = getTextContent()
  const cursorPos = getCursorPosition()

  // Extract text from mention start to cursor
  const searchText = text.slice(mentionStartPosition.value, cursorPos)
  mentionSearchQuery.value = searchText
}

function handleMentionSelect(item: MentionItem) {
  if (!editorRef.value) return

  // Remove the @ and search text we typed
  // mentionStartPosition is right after the @, so @ is at position - 1
  const text = getTextContent()
  const atPosition = mentionStartPosition.value - 1
  const beforeAt = text.slice(0, Math.max(0, atPosition))
  const afterCursor = text.slice(getCursorPosition())

  // Clear and rebuild content with mention chip
  editorRef.value.innerHTML = ''

  if (beforeAt) {
    editorRef.value.appendChild(document.createTextNode(beforeAt))
  }

  const chip = document.createElement('span')
  chip.className = 'mention-chip'
  chip.contentEditable = 'false'
  chip.dataset.mention = JSON.stringify(item.metadata)
  chip.textContent = `@${item.title}`
  editorRef.value.appendChild(chip)

  // Add space after chip and remaining text
  editorRef.value.appendChild(document.createTextNode('\u00A0' + afterCursor))

  closeMention()

  nextTick(() => {
    moveCursorToEnd(editorRef.value!)
    emit('update:modelValue', getTextContent())
  })
}

function handleSend() {
  const mentions = extractMentions()
  const text = getSerializedContent()

  emit('send', { text, mentions })

  // Clear editor
  if (editorRef.value) {
    editorRef.value.innerHTML = ''
    emit('update:modelValue', '')
  }
}

function getTextContent(): string {
  return editorRef.value?.textContent || ''
}

function getCursorPosition(): number {
  const selection = window.getSelection()
  if (!selection || !selection.rangeCount || !editorRef.value) return 0

  const range = selection.getRangeAt(0)
  const preCaretRange = range.cloneRange()
  preCaretRange.selectNodeContents(editorRef.value)
  preCaretRange.setEnd(range.startContainer, range.startOffset)
  return preCaretRange.toString().length
}

function getCaretRect(): DOMRect | null {
  const selection = window.getSelection()
  if (!selection || !selection.rangeCount) return null

  const range = selection.getRangeAt(0)
  const rects = range.getClientRects()

  if (rects.length > 0) {
    return rects[0]
  }

  // Fallback: create a temporary span to get position
  const span = document.createElement('span')
  span.textContent = '\u200B'
  range.insertNode(span)
  const rect = span.getBoundingClientRect()
  span.remove()

  // Normalize the range after removing span
  selection.removeAllRanges()
  selection.addRange(range)

  return rect
}

function insertTextAtCursor(text: string) {
  const selection = window.getSelection()
  if (!selection || !selection.rangeCount) return

  const range = selection.getRangeAt(0)
  range.deleteContents()
  range.insertNode(document.createTextNode(text))
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}

function extractMentions(): MentionItem[] {
  const mentions: MentionItem[] = []
  const mentionEls = editorRef.value?.querySelectorAll('[data-mention]') || []

  mentionEls.forEach(el => {
    try {
      const metadata = JSON.parse(el.getAttribute('data-mention') || '{}')
      mentions.push({
        title: el.textContent?.replace('@', '') || '',
        description: '',
        metadata
      })
    } catch {
      // Ignore parse errors
    }
  })

  return mentions
}

function getSerializedContent(): string {
  if (!editorRef.value) return ''

  let result = ''
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      result += node.textContent
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement
      if (el.hasAttribute('data-mention')) {
        result += `<< ${el.getAttribute('data-mention')} >>`
      } else if (el.tagName === 'BR') {
        result += '\n'
      } else if (el.tagName === 'DIV' || el.tagName === 'P') {
        if (result && !result.endsWith('\n')) {
          result += '\n'
        }
        el.childNodes.forEach(walk)
      } else {
        el.childNodes.forEach(walk)
      }
    }
  }

  editorRef.value.childNodes.forEach(walk)
  return result.trim()
}

onMounted(() => {
  if (props.modelValue && editorRef.value) {
    editorRef.value.textContent = props.modelValue
  }
})

watch(() => props.modelValue, (newVal) => {
  if (editorRef.value && getTextContent() !== newVal) {
    editorRef.value.textContent = newVal || ''
    if (newVal) {
      nextTick(() => moveCursorToEnd(editorRef.value!))
    }
  }
})
</script>

<style scoped>
.chat-input-container {
  width: 100%;
  padding: 16px;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
}

.input-wrapper {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
}

.chat-editor {
  min-height: 28px;
  max-height: 200px;
  overflow-y: auto;
  outline: none;
  white-space: pre-wrap;
  word-wrap: break-word;
  font-size: 14px;
  line-height: 1.5;
  color: #1a202c;
}

.chat-editor:empty::before {
  content: attr(data-placeholder);
  color: #9ca3af;
  pointer-events: none;
}

.chat-editor.disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.chat-editor :deep(.mention-chip) {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  margin: 0 2px;
  background: #dbeafe;
  border-radius: 9999px;
  font-size: 13px;
  color: #1d4ed8;
  vertical-align: baseline;
  user-select: none;
}

.input-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.at-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: white;
  color: #64748b;
  cursor: pointer;
  transition: all 0.15s;
}

.at-button:hover:not(:disabled) {
  border-color: #94a3b8;
  color: #475569;
  background: #f8fafc;
}

.at-button.active {
  border-color: #3b82f6;
  color: #3b82f6;
  background: #eff6ff;
}

.at-button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.send-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: #3b82f6;
  color: white;
  cursor: pointer;
  transition: background 0.15s;
}

.send-button:hover:not(:disabled) {
  background: #2563eb;
}

.send-button:disabled {
  background: #cbd5e1;
  cursor: not-allowed;
}
</style>

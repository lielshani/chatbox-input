<template>
  <div class="app">
    <header class="header">
      <h1>Ask Holmes</h1>
      <p class="subtitle">AI-powered Kubernetes assistant</p>
    </header>

    <main class="chat-container">
      <div class="messages-area">
        <div v-if="messages.length === 0" class="empty-state">
          <div class="empty-icon">
            <svg viewBox="0 0 24 24" width="48" height="48">
              <path fill="currentColor" d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12z"/>
              <path fill="currentColor" d="M7 9h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z"/>
            </svg>
          </div>
          <p>Ask a question about your Kubernetes cluster</p>
          <p class="hint">Use @ to mention apps, nodes, jobs, or alerts for context</p>
        </div>

        <div v-else class="messages-list">
          <div
            v-for="(msg, idx) in messages"
            :key="idx"
            class="message"
            :class="msg.role"
          >
            <div class="message-header">
              <span class="role-label">{{ msg.role === 'user' ? 'You' : 'Holmes' }}</span>
            </div>
            <div class="message-content">
              <template v-for="(seg, sIdx) in parseMessageSegments(msg.text)" :key="sIdx">
                <span v-if="seg.type === 'mention'" class="mention-tag">@{{ seg.content }}</span
                ><span v-else>{{ seg.content }}</span>
              </template>
            </div>
          </div>

          <div v-if="waitingForResponse" class="message assistant">
            <div class="message-header">
              <span class="role-label">Holmes</span>
            </div>
            <div class="message-content thinking">
              <span class="dot"></span>
              <span class="dot"></span>
              <span class="dot"></span>
            </div>
          </div>
        </div>
      </div>

      <ChatInput
        :mention-groups="mentionData"
        placeholder="Ask Holmes about your cluster..."
        @send="handleSend"
      />
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import ChatInput from './components/ChatInput.vue'
import { mockMentionData } from './mockData'
import type { MentionItem } from './types'

interface Message {
  role: 'user' | 'assistant'
  text: string
  mentions: MentionItem[]
}

interface MessageSegment {
  type: 'text' | 'mention'
  content: string
}

const mentionData = mockMentionData
const messages = ref<Message[]>([])
const waitingForResponse = ref(false)

function handleSend(payload: { text: string; mentions: MentionItem[] }) {
  messages.value.push({
    role: 'user',
    text: payload.text,
    mentions: payload.mentions
  })

  // Simulate AI thinking (no actual response since there's no backend)
  waitingForResponse.value = true
  setTimeout(() => {
    waitingForResponse.value = false
    messages.value.push({
      role: 'assistant',
      text: 'This is a demo application without a backend. In the real app, Holmes would analyze the mentioned resources and provide insights.',
      mentions: []
    })
  }, 1500)
}

function parseMessageSegments(text: string): MessageSegment[] {
  const segments: MessageSegment[] = []
  const regex = /<<\s*(.*?)\s*>>/g
  let lastIndex = 0
  let match

  while ((match = regex.exec(text)) !== null) {
    // Add text before marker
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) })
    }
    // Add mention from marker metadata
    try {
      const metadata = JSON.parse(match[1])
      segments.push({ type: 'mention', content: metadata.name || 'unknown' })
    } catch {
      // If parsing fails, treat as text
      segments.push({ type: 'text', content: match[0] })
    }
    lastIndex = regex.lastIndex
  }
  // Add remaining text after last marker
  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) })
  }
  return segments
}
</script>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f8fafc;
}

.header {
  padding: 16px 24px;
  background: white;
  border-bottom: 1px solid #e2e8f0;
}

.header h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: #1a202c;
}

.subtitle {
  margin: 4px 0 0;
  font-size: 14px;
  color: #64748b;
}

.chat-container {
  display: flex;
  flex-direction: column;
  flex: 1;
  max-width: 800px;
  width: 100%;
  margin: 0 auto;
  overflow: hidden;
}

.messages-area {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  text-align: center;
  color: #64748b;
}

.empty-icon {
  margin-bottom: 16px;
  color: #94a3b8;
}

.hint {
  margin-top: 8px;
  font-size: 13px;
  color: #94a3b8;
}

.messages-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.message {
  padding: 12px 16px;
  border-radius: 12px;
  max-width: 85%;
}

.message.user {
  align-self: flex-end;
  background: #3b82f6;
  color: white;
}

.message.assistant {
  align-self: flex-start;
  background: white;
  border: 1px solid #e2e8f0;
}

.message-header {
  margin-bottom: 4px;
}

.role-label {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.8;
}

.message-content {
  font-size: 14px;
  line-height: 1.5;
}

.mention-tag {
  display: inline-block;
  padding: 2px 8px;
  margin-right: 4px;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 9999px;
  font-size: 12px;
}

.message.assistant .mention-tag {
  background: #E6EAEB;
  color: #4a5568;
}

.thinking {
  display: flex;
  gap: 4px;
}

.dot {
  width: 8px;
  height: 8px;
  background: #94a3b8;
  border-radius: 50%;
  animation: bounce 1.4s infinite ease-in-out both;
}

.dot:nth-child(1) { animation-delay: -0.32s; }
.dot:nth-child(2) { animation-delay: -0.16s; }

@keyframes bounce {
  0%, 80%, 100% { transform: scale(0); }
  40% { transform: scale(1); }
}
</style>

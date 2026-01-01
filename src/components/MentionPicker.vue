<template>
  <Teleport to="body">
    <div
      v-if="show"
      ref="dropdownRef"
      class="mention-dropdown"
      :style="dropdownStyle"
    >
      <div class="dropdown-header">
        {{ matchesCount }} matches on demo-cluster
      </div>

      <div v-if="filteredGroups.length === 0" class="no-results">
        No matches found
      </div>

      <div v-else ref="itemsContainerRef">
        <div
          v-for="(group, groupIdx) in filteredGroups"
          :key="group.group"
          class="mention-group"
        >
          <div class="group-header">
            <button
              v-if="expandedGroups[group.group]"
              class="collapse-btn"
              @click.stop="toggleGroup(group.group)"
            >
              <svg viewBox="0 0 24 24" width="12" height="12">
                <path fill="currentColor" d="M7 10l5 5 5-5z"/>
              </svg>
            </button>
            <span class="group-title">{{ group.group }} ({{ group.items.length }})</span>
          </div>

          <div
            v-for="(item, itemIdx) in getVisibleItems(group)"
            :key="item.title + itemIdx"
            class="mention-item"
            :class="{ active: isActive(groupIdx, itemIdx) }"
            @mousedown.prevent
            @click="selectItem(item)"
          >
            <div class="item-title">{{ item.title }}</div>
            <div class="item-description">{{ item.description }}</div>
          </div>

          <button
            v-if="!expandedGroups[group.group] && group.items.length > 3"
            class="show-more-btn"
            :class="{ active: isShowMoreActive(groupIdx) }"
            @click.stop="toggleGroup(group.group)"
          >
            ...{{ group.items.length - 3 }} more
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { matchSorter } from 'match-sorter'
import type { MentionGroup, MentionItem } from '../types'

const props = defineProps<{
  show: boolean
  groups: MentionGroup[]
  searchQuery: string
  anchorRect: DOMRect | null
}>()

const emit = defineEmits<{
  (e: 'select', item: MentionItem): void
  (e: 'close'): void
}>()

const dropdownRef = ref<HTMLElement>()

const activeGroupIndex = ref(0)
const activeItemIndex = ref(0)
const showMoreActive = ref(false)
const expandedGroups = ref<Record<string, boolean>>({})

const filteredGroups = computed<MentionGroup[]>(() => {
  const query = props.searchQuery.trim()

  if (!query) {
    return props.groups
  }

  return props.groups
    .map(group => ({
      group: group.group,
      items: matchSorter(group.items, query, {
        keys: ['title', 'description', 'metadata.namespace', 'metadata.name', 'metadata.kind', 'metadata.type']
      })
    }))
    .filter(group => group.items.length > 0)
})

const matchesCount = computed(() => {
  return filteredGroups.value.reduce((sum, g) => sum + g.items.length, 0)
})

const dropdownStyle = computed(() => {
  if (!props.anchorRect) return { display: 'none' }

  const dropdownHeight = dropdownRef.value?.clientHeight || 300
  return {
    top: `${props.anchorRect.top - dropdownHeight - 8}px`,
    left: `${props.anchorRect.left}px`
  }
})

// Reset state when groups change
watch(() => props.groups, () => {
  const visibility: Record<string, boolean> = {}
  props.groups.forEach(g => { visibility[g.group] = false })
  expandedGroups.value = visibility
}, { immediate: true })

// Reset selection when search query changes
watch(() => props.searchQuery, () => {
  activeGroupIndex.value = 0
  activeItemIndex.value = 0
  showMoreActive.value = false
})

// Reset when picker opens
watch(() => props.show, (newVal) => {
  if (newVal) {
    activeGroupIndex.value = 0
    activeItemIndex.value = 0
    showMoreActive.value = false
    // Reset expanded groups
    const visibility: Record<string, boolean> = {}
    props.groups.forEach(g => { visibility[g.group] = false })
    expandedGroups.value = visibility
  }
})

function getVisibleItems(group: MentionGroup): MentionItem[] {
  if (expandedGroups.value[group.group]) {
    return group.items
  }
  return group.items.slice(0, 3)
}

function toggleGroup(groupName: string) {
  expandedGroups.value[groupName] = !expandedGroups.value[groupName]
}

function isActive(groupIdx: number, itemIdx: number): boolean {
  return !showMoreActive.value && activeGroupIndex.value === groupIdx && activeItemIndex.value === itemIdx
}

function isShowMoreActive(groupIdx: number): boolean {
  return showMoreActive.value && activeGroupIndex.value === groupIdx
}

function moveSelection(direction: 'up' | 'down') {
  const groups = filteredGroups.value
  if (groups.length === 0) return

  const currentGroup = groups[activeGroupIndex.value]
  if (!currentGroup) {
    activeGroupIndex.value = 0
    activeItemIndex.value = 0
    return
  }

  const visibleItems = getVisibleItems(currentGroup)
  const hasShowMore = !expandedGroups.value[currentGroup.group] && currentGroup.items.length > 3

  if (direction === 'down') {
    if (showMoreActive.value) {
      if (activeGroupIndex.value < groups.length - 1) {
        activeGroupIndex.value++
        activeItemIndex.value = 0
        showMoreActive.value = false
      }
    } else if (activeItemIndex.value < visibleItems.length - 1) {
      activeItemIndex.value++
    } else if (hasShowMore) {
      showMoreActive.value = true
    } else if (activeGroupIndex.value < groups.length - 1) {
      activeGroupIndex.value++
      activeItemIndex.value = 0
    }
  } else {
    if (showMoreActive.value) {
      showMoreActive.value = false
      activeItemIndex.value = visibleItems.length - 1
    } else if (activeItemIndex.value > 0) {
      activeItemIndex.value--
    } else if (activeGroupIndex.value > 0) {
      activeGroupIndex.value--
      const prevGroup = groups[activeGroupIndex.value]
      const prevHasShowMore = !expandedGroups.value[prevGroup.group] && prevGroup.items.length > 3
      if (prevHasShowMore) {
        showMoreActive.value = true
      } else {
        activeItemIndex.value = getVisibleItems(prevGroup).length - 1
      }
    }
  }

  scrollActiveIntoView()
}

function scrollActiveIntoView() {
  nextTick(() => {
    const activeEl = dropdownRef.value?.querySelector('.active')
    activeEl?.scrollIntoView({ block: 'nearest' })
  })
}

function handleEnter() {
  if (showMoreActive.value) {
    const group = filteredGroups.value[activeGroupIndex.value]
    if (group) {
      expandedGroups.value[group.group] = true
      showMoreActive.value = false
    }
    return
  }

  const group = filteredGroups.value[activeGroupIndex.value]
  const item = group?.items[activeItemIndex.value]
  if (item) {
    selectItem(item)
  }
}

function selectItem(item: MentionItem) {
  emit('select', item)
}

function handleKeydown(event: KeyboardEvent) {
  if (!props.show) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveSelection('down')
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveSelection('up')
  } else if (event.key === 'Enter') {
    event.preventDefault()
    handleEnter()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}

function handleClickOutside(event: MouseEvent) {
  if (!props.show) return

  const target = event.target as HTMLElement
  if (dropdownRef.value && !dropdownRef.value.contains(target)) {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('mousedown', handleClickOutside)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('mousedown', handleClickOutside)
})

defineExpose({
  moveSelection,
  handleEnter
})
</script>

<style scoped>
.mention-dropdown {
  position: fixed;
  width: 260px;
  max-height: 375px;
  background: white;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  overflow-y: auto;
  z-index: 1000;
}

.dropdown-header {
  position: sticky;
  top: 0;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 600;
  color: #1a202c;
  background: white;
  border-bottom: 1px solid #e2e8f0;
}

.no-results {
  padding: 16px;
  text-align: center;
  color: #64748b;
  font-size: 13px;
}

.mention-group {
  border-bottom: 1px solid #f1f5f9;
}

.mention-group:last-child {
  border-bottom: none;
}

.group-header {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  padding: 4px 12px;
  background: #f8fafc;
}

.collapse-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
  border: none;
  background: none;
  cursor: pointer;
  color: #64748b;
  border-radius: 2px;
}

.collapse-btn:hover {
  background: #e2e8f0;
}

.group-title {
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.mention-item {
  padding: 8px 12px;
  cursor: pointer;
  transition: background 0.1s;
}

.mention-item:hover,
.mention-item.active {
  background: #f1f5f9;
}

.item-title {
  font-size: 13px;
  font-weight: 500;
  color: #1a202c;
}

.item-description {
  font-size: 11px;
  color: #64748b;
  margin-top: 2px;
}

.show-more-btn {
  display: block;
  width: 100%;
  padding: 6px 12px;
  font-size: 12px;
  color: #3b82f6;
  background: none;
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background 0.1s;
}

.show-more-btn:hover,
.show-more-btn.active {
  background: #f1f5f9;
}
</style>

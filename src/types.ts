export interface MentionItem {
  title: string
  description: string
  metadata: {
    type: 'service' | 'job' | 'issue' | 'node'
    namespace?: string
    kind?: string
    name?: string
    id?: string
  }
}

export interface MentionGroup {
  group: string
  items: MentionItem[]
}

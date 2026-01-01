import type { MentionGroup } from './types'

export const mockMentionData: MentionGroup[] = [
  {
    group: 'Apps',
    items: [
      {
        title: 'nginx-ingress',
        description: 'Deployment | ingress-nginx',
        metadata: {
          type: 'service',
          namespace: 'ingress-nginx',
          kind: 'Deployment',
          name: 'nginx-ingress'
        }
      },
      {
        title: 'api-gateway',
        description: 'Deployment | default',
        metadata: {
          type: 'service',
          namespace: 'default',
          kind: 'Deployment',
          name: 'api-gateway'
        }
      },
      {
        title: 'redis-master',
        description: 'StatefulSet | redis',
        metadata: {
          type: 'service',
          namespace: 'redis',
          kind: 'StatefulSet',
          name: 'redis-master'
        }
      },
      {
        title: 'postgres-primary',
        description: 'StatefulSet | database',
        metadata: {
          type: 'service',
          namespace: 'database',
          kind: 'StatefulSet',
          name: 'postgres-primary'
        }
      },
      {
        title: 'frontend-web',
        description: 'Deployment | frontend',
        metadata: {
          type: 'service',
          namespace: 'frontend',
          kind: 'Deployment',
          name: 'frontend-web'
        }
      },
      {
        title: 'auth-service',
        description: 'Deployment | auth',
        metadata: {
          type: 'service',
          namespace: 'auth',
          kind: 'Deployment',
          name: 'auth-service'
        }
      }
    ]
  },
  {
    group: 'Jobs',
    items: [
      {
        title: 'backup-daily',
        description: 'CronJob | backup',
        metadata: {
          type: 'job',
          namespace: 'backup',
          name: 'backup-daily'
        }
      },
      {
        title: 'cleanup-logs',
        description: 'CronJob | monitoring',
        metadata: {
          type: 'job',
          namespace: 'monitoring',
          name: 'cleanup-logs'
        }
      },
      {
        title: 'data-migration',
        description: 'Job | database',
        metadata: {
          type: 'job',
          namespace: 'database',
          name: 'data-migration'
        }
      },
      {
        title: 'report-generator',
        description: 'CronJob | analytics',
        metadata: {
          type: 'job',
          namespace: 'analytics',
          name: 'report-generator'
        }
      }
    ]
  },
  {
    group: 'Firing Alerts',
    items: [
      {
        title: 'HighMemoryUsage',
        description: 'redis-master | redis',
        metadata: {
          type: 'issue',
          id: 'alert-001',
          name: 'HighMemoryUsage'
        }
      },
      {
        title: 'PodCrashLooping',
        description: 'api-gateway | default',
        metadata: {
          type: 'issue',
          id: 'alert-002',
          name: 'PodCrashLooping'
        }
      },
      {
        title: 'DiskSpaceLow',
        description: 'postgres-primary | database',
        metadata: {
          type: 'issue',
          id: 'alert-003',
          name: 'DiskSpaceLow'
        }
      },
      {
        title: 'HighLatency',
        description: 'nginx-ingress | ingress-nginx',
        metadata: {
          type: 'issue',
          id: 'alert-004',
          name: 'HighLatency'
        }
      },
      {
        title: 'CPUThrottling',
        description: 'frontend-web | frontend',
        metadata: {
          type: 'issue',
          id: 'alert-005',
          name: 'CPUThrottling'
        }
      }
    ]
  },
  {
    group: 'Nodes',
    items: [
      {
        title: 'node-pool-1-abc123',
        description: 'Ready | 4 CPU, 16GB',
        metadata: {
          type: 'node',
          name: 'node-pool-1-abc123'
        }
      },
      {
        title: 'node-pool-1-def456',
        description: 'Ready | 4 CPU, 16GB',
        metadata: {
          type: 'node',
          name: 'node-pool-1-def456'
        }
      },
      {
        title: 'node-pool-2-ghi789',
        description: 'Ready | 8 CPU, 32GB',
        metadata: {
          type: 'node',
          name: 'node-pool-2-ghi789'
        }
      },
      {
        title: 'node-pool-2-jkl012',
        description: 'NotReady | 8 CPU, 32GB',
        metadata: {
          type: 'node',
          name: 'node-pool-2-jkl012'
        }
      }
    ]
  }
]

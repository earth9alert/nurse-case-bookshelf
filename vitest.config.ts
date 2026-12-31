import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Never read .env.local: tests must not be able to reach the real Supabase project
  envDir: false,
  test: { include: ['src/**/*.test.ts', 'supabase/**/*.test.ts'], environment: 'node' },
})

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Every test must give the same answer whatever time zone the machine is in.
    env: { TZ: process.env.TZ ?? 'Pacific/Kiritimati' },
  },
});

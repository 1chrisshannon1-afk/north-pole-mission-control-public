import { defineConfig } from 'vitest/config';

// The tests that need the Firestore and Auth emulators, run by `npm run test:emulator` inside
// `firebase emulators:exec`. They share one emulator, so the files run one after another.
export default defineConfig({
  test: {
    include: ['src/**/*.emulator.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20_000,
  },
});

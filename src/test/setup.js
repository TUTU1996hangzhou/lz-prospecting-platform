import { beforeAll, afterAll } from 'vitest'

// Set up global test environment
beforeAll(() => {
  // jsdom provides crypto.subtle automatically in modern versions
  // No stub needed - vitest with jsdom environment supports Web Crypto API
})

afterAll(() => {
  // Cleanup if needed
})
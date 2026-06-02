import { describe, it, expect } from 'vitest'
import { computeSHA256, downloadFile } from '../../utils/file.js'

describe('File Utility Tests', () => {
  describe('computeSHA256', () => {
    it('should compute SHA-256 hash for a File object', async () => {
      // Create a mock File object
      const content = 'test content for hashing'
      const blob = new Blob([content], { type: 'text/plain' })
      const file = new File([blob], 'test.txt', { type: 'text/plain' })

      const hash = await computeSHA256(file)
      expect(hash).toBeDefined()
      expect(typeof hash).toBe('string')
      expect(hash.length).toBe(64) // SHA-256 produces 64 hex characters
    })

    it('should compute same hash for same content', async () => {
      const content = 'same content'
      const blob1 = new Blob([content], { type: 'text/plain' })
      const blob2 = new Blob([content], { type: 'text/plain' })
      const file1 = new File([blob1], 'test1.txt', { type: 'text/plain' })
      const file2 = new File([blob2], 'test2.txt', { type: 'text/plain' })

      const hash1 = await computeSHA256(file1)
      const hash2 = await computeSHA256(file2)

      expect(hash1).toBe(hash2)
    })

    it('should compute different hash for different content', async () => {
      const blob1 = new Blob(['content1'], { type: 'text/plain' })
      const blob2 = new Blob(['content2'], { type: 'text/plain' })
      const file1 = new File([blob1], 'test1.txt', { type: 'text/plain' })
      const file2 = new File([blob2], 'test2.txt', { type: 'text/plain' })

      const hash1 = await computeSHA256(file1)
      const hash2 = await computeSHA256(file2)

      expect(hash1).not.toBe(hash2)
    })

    it('should handle empty file', async () => {
      const blob = new Blob([''], { type: 'text/plain' })
      const file = new File([blob], 'empty.txt', { type: 'text/plain' })

      const hash = await computeSHA256(file)
      expect(hash).toBeDefined()
      expect(hash.length).toBe(64)
    })
  })

  describe('downloadFile', () => {
    it('should be defined as a function', () => {
      expect(typeof downloadFile).toBe('function')
    })

    it('should create a download link without errors', () => {
      const blob = new Blob(['test content'], { type: 'text/plain' })
      // Just verify it doesn't throw - actual DOM manipulation tested in E2E
      expect(() => downloadFile(blob, 'test.txt')).not.toThrow()
    })
  })
})
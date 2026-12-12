import axios from 'axios'
import { createWriteStream } from 'fs'
import { pipeline } from 'stream/promises'

/**
 * Download a remote video URL directly to a local file path.
 */
export async function downloadFileFromUrl(url, outputPath) {
  const response = await axios.get(url, {
    responseType: 'stream',
    timeout: 180000,
  })
  await pipeline(response.data, createWriteStream(outputPath))
  return outputPath
}

/**
 * Poll an async operation until it resolves to a final result or times out.
 */
export async function pollUntil(fn, { intervalMs = 4000, maxAttempts = 90, label = 'Video AI' } = {}) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const outcome = await fn(attempt)
    if (outcome?.done) {
      return outcome.result
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  throw new Error(`${label} timeout setelah ${Math.round((intervalMs * maxAttempts) / 1000)} detik`)
}

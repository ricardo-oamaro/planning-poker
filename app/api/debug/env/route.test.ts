/**
 * @jest-environment node
 */
import { GET } from './route'

describe('GET /api/debug/env', () => {
  const originalEnv = process.env

  beforeEach(() => {
    process.env = { ...originalEnv }
    delete process.env.NODE_ENV // Reset to allow test control
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('should return 404 in production', async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'production',
    }

    const response = await GET()
    const data = await response.json()

    expect(response.status).toBe(404)
    expect(data.error).toBe('Not found')
  })

  it('should return env check with all vars present', async () => {
    process.env = {
      ...originalEnv,
      KV_REST_API_URL: 'https://test.upstash.io',
      KV_REST_API_TOKEN: 'test-token',
      UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'redis-token',
      'UPSTASH-KV_KV_REST_API_URL': 'https://kv.upstash.io',
      'UPSTASH-KV_KV_REST_API_TOKEN': 'kv-token',
      UPSTASH_KV_REST_API_URL: 'https://upstash-kv.io',
      UPSTASH_KV_REST_API_TOKEN: 'upstash-kv-token',
    }

    const response = await GET()
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data).toHaveProperty('availableRedisVars')
    expect(data).toHaveProperty('envCheck')
    expect(data.envCheck.KV_REST_API_URL).toBe(true)
    expect(data.envCheck.KV_REST_API_TOKEN).toBe(true)
  })

  it('should return false for missing env vars', async () => {
    process.env = { ...originalEnv }
    delete process.env.KV_REST_API_URL
    delete process.env.KV_REST_API_TOKEN

    const response = await GET()
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.envCheck.KV_REST_API_URL).toBe(false)
    expect(data.envCheck.KV_REST_API_TOKEN).toBe(false)
  })

  it('should list available Redis/KV related env vars', async () => {
    process.env = {
      ...originalEnv,
      KV_REST_API_URL: 'test',
      UPSTASH_REDIS_REST_URL: 'test',
      SOME_OTHER_VAR: 'test',
    }

    const response = await GET()
    const data = await response.json()

    expect(data.availableRedisVars).toContain('KV_REST_API_URL')
    expect(data.availableRedisVars).toContain('UPSTASH_REDIS_REST_URL')
    expect(data.availableRedisVars).not.toContain('SOME_OTHER_VAR')
  })

  it('should not expose actual env var values', async () => {
    process.env = {
      ...originalEnv,
      KV_REST_API_URL: 'secret-url',
      KV_REST_API_TOKEN: 'secret-token',
    }

    const response = await GET()
    const data = await response.json()
    const responseText = JSON.stringify(data)

    expect(responseText).not.toContain('secret-url')
    expect(responseText).not.toContain('secret-token')
    expect(data.envCheck.KV_REST_API_URL).toBe(true)
    expect(data.envCheck.KV_REST_API_TOKEN).toBe(true)
  })

  it('should handle env vars with hyphens in name', async () => {
    process.env = {
      ...originalEnv,
      'UPSTASH-KV_KV_REST_API_URL': 'test-url',
      'UPSTASH-KV_KV_REST_API_TOKEN': 'test-token',
    }

    const response = await GET()
    const data = await response.json()

    expect(data.envCheck['UPSTASH-KV_KV_REST_API_URL']).toBe(true)
    expect(data.envCheck['UPSTASH-KV_KV_REST_API_TOKEN']).toBe(true)
  })
})

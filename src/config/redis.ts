import { Redis } from "ioredis";
import { env } from "./env.js";

let redisClient: Redis | null = null;
let redisReady = false;
let initAttempted = false;
let initialErrorLogged = false;

export const isRedisConnected = (): boolean => redisReady;

/**
 * Initializes a singleton Redis connection if REDIS_URL is configured.
 * Never throws or crashes the server if Redis is unavailable — all callers
 * automatically degrade to MongoDB / in-memory fallback.
 */
export const initRedis = (): void => {
  if (!env.REDIS_URL) {
    if (!initAttempted) {
      initAttempted = true;
      console.log("Redis cache skipped (REDIS_URL not configured — using fallback)");
    }
    return;
  }
  getRedisClient();
};

export const getRedisClient = (): Redis | null => {
  if (!env.REDIS_URL) return null;
  if (initAttempted) return redisReady ? redisClient : null;

  initAttempted = true;
  try {
    const client = new Redis(env.REDIS_URL, {
      family: 0,
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      lazyConnect: false,
      connectTimeout: 5000,
      retryStrategy: (times: number) => Math.min(times * 500, 10000),
    });

    client.on("ready", () => {
      redisReady = true;
      initialErrorLogged = false;
      console.log("Redis connected & ready for caching/rate-limiting");
    });

    client.on("error", (err: Error) => {
      if (redisReady || !initialErrorLogged) {
        initialErrorLogged = true;
        console.warn("Redis connection error (using fallback):", err.message);
      }
      redisReady = false;
    });

    client.on("close", () => {
      redisReady = false;
    });

    redisClient = client;
  } catch (err) {
    console.warn("Redis init skipped:", (err as Error).message);
    redisClient = null;
    redisReady = false;
  }

  return redisReady ? redisClient : null;
};

export const cacheGetJson = async <T>(key: string): Promise<T | null> => {
  const client = getRedisClient();
  if (!client) return null;
  try {
    const raw = await client.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

export const cacheSetJson = async (
  key: string,
  value: unknown,
  ttlSeconds = 120
): Promise<void> => {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Graceful no-op
  }
};

export const cacheDeleteKey = async (key: string): Promise<void> => {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.del(key);
  } catch {
    // Graceful no-op
  }
};

/**
 * Distributed fixed-window rate limit counter in Redis.
 * Returns null if Redis is not configured/ready so callers can fall back to local memory.
 */
export const incrementDistributedRateLimit = async (
  key: string,
  windowSeconds: number
): Promise<{ count: number; ttlSeconds: number } | null> => {
  const client = getRedisClient();
  if (!client) return null;
  try {
    const count = await client.incr(key);
    if (count === 1) {
      await client.expire(key, windowSeconds);
    }
    const ttl = await client.ttl(key);
    return { count, ttlSeconds: ttl > 0 ? ttl : windowSeconds };
  } catch {
    return null;
  }
};

const { createClient } = require('redis');

const redisUrl = process.env.REDIS_URL;
const client = redisUrl ? createClient({ url: redisUrl }) : null;

if (client) {
  client.on('error', (error) => {
    console.error('Redis cache error:', error.message);
  });
}

async function connectRedis() {
  if (!client) {
    return;
  }

  try {
    await client.connect();
  } catch (error) {
    console.error('Redis connection failed; continuing without response caching:', error.message);
  }
}

async function getJson(key) {
  if (!client || !client.isReady) return null;

  try {
    const value = await client.get(key);
    return value === null ? null : JSON.parse(value);
  } catch (error) {
    console.error('Redis cache read failed:', error.message);
    return null;
  }
}

async function setJson(key, value, ttlSeconds) {
  if (!client || !client.isReady) return;

  try {
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch (error) {
    console.error('Redis cache write failed:', error.message);
  }
}

async function increment(key) {
  if (!client || !client.isReady) return;

  try {
    await client.incr(key);
  } catch (error) {
    console.error('Redis cache invalidation failed:', error.message);
  }
}

module.exports = { connectRedis, getJson, setJson, increment };

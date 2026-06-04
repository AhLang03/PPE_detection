// frontend/src/utils/cache.ts
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 30000; // 30 seconds

export const cachedFetch = async (key: string, fetcher: () => Promise<any>) => {
  const cached = cache.get(key);
  const now = Date.now();

  // ✅ Return cached data if fresh
  if (cached && now - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  // ✅ Fetch fresh data and cache it
  const data = await fetcher();
  cache.set(key, { data, timestamp: now });
  return data;
};

export const invalidateCache = (key: string) => {
  cache.delete(key);
};
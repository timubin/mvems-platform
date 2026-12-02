import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client?: Redis;
  private readonly logger = new Logger('RedisService');

  onModuleInit() {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      this.logger.warn('REDIS_URL is not set. Redis cache is disabled.');
      return;
    }

    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
    });

    this.client.on('error', (err) => {
      this.logger.error('Redis error', err);
    });

    this.client.on('connect', () => {
      this.logger.log('Redis connected');
    });

    this.client.connect().catch((err) => {
      this.logger.error('Failed to connect to Redis', err);
    });
  }

  isAvailable(): boolean {
    return !!this.client;
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    const pong = await this.client.ping();
    return pong === 'PONG';
  }

  async set(key: string, value: any, ttl?: number) {
    if (!this.client) return;
    const val = typeof value === 'string' ? value : JSON.stringify(value);
    if (ttl) {
      await this.client.set(key, val, 'EX', ttl);
    } else {
      await this.client.set(key, val);
    }
  }

  async setNx(
    key: string,
    value: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    if (!this.client) return true;
    const result = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.client) return null;
    const val = await this.client.get(key);
    if (!val) return null;
    try {
      return JSON.parse(val) as T;
    } catch {
      return val as unknown as T;
    }
  }

  async exists(key: string): Promise<boolean> {
    if (!this.client) return false;
    const count = await this.client.exists(key);
    return count > 0;
  }

  async mget(keys: string[]): Promise<(string | null)[]> {
    if (!this.client || keys.length === 0) return keys.map(() => null);
    return this.client.mget(...keys);
  }

  async ttlSeconds(key: string): Promise<number> {
    if (!this.client) return -1;
    return this.client.ttl(key);
  }

  async incrWithTtl(key: string, ttlSeconds: number): Promise<number> {
    if (!this.client) return 0;
    const count = await this.client.incr(key);
    if (count === 1) {
      await this.client.expire(key, ttlSeconds);
    }
    return count;
  }

  async del(key: string) {
    if (!this.client) return;
    await this.client.del(key);
  }

  onModuleDestroy() {
    this.client?.disconnect();
  }
}

import { Controller, Get, Optional } from '@nestjs/common';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';
import { RedisService } from './redis.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  async healthCheck() {
    let database = 'unknown';
    let redis = 'unknown';

    if (this.prisma) {
      try {
        await this.prisma.$queryRaw`SELECT 1`;
        database = 'connected';
      } catch {
        database = 'disconnected';
      }
    }

    if (this.redis) {
      try {
        const ok = await this.redis.ping();
        redis = ok ? 'connected' : 'degraded';
      } catch {
        redis = 'disconnected';
      }
    }

    const healthy = database !== 'disconnected';
    return {
      status: healthy ? 'ok' : 'degraded',
      database,
      redis,
      timestamp: new Date().toISOString(),
    };
  }
}

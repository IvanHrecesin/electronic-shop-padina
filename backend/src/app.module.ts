import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from './audit/audit.service';
import { AuthModule } from './auth/auth.module';
import { Public } from './common/auth-user';
import { SequenceModule } from './common/sequence.service';
import { CompanyController } from './company/company.controller';
import { CustomersModule } from './customers/customers.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { InventoryModule } from './inventory/inventory.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { PrismaModule, PrismaService } from './prisma/prisma.service';
import { ProductsModule } from './products/products.module';
import { UsersModule } from './users/users.controller';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', database: 'ok', time: new Date().toISOString() };
  }
}

@Module({
  imports: [
    // Global rate limit: 300 requests / minute / IP (stricter limits on auth routes).
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }] }),
    PrismaModule,
    AuditModule,
    SequenceModule,
    AuthModule,
    UsersModule,
    DashboardModule,
    ProductsModule,
    CustomersModule,
    SuppliersModule,
    InventoryModule,
  ],
  controllers: [HealthController, CompanyController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

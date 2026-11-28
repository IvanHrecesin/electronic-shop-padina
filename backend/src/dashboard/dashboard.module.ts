import { Controller, Get, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../auth/permissions';
import { CurrentUser, RequirePermissions, type AuthUser } from '../common/auth-user';
import { DashboardService } from './dashboard.service';

const ALLOWED_DAYS = [7, 30, 90, 365];

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  summary(@CurrentUser() user: AuthUser) {
    return this.dashboard.summary(user);
  }

  @Get('charts')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  @ApiQuery({ name: 'days', required: false, enum: ALLOWED_DAYS })
  charts(@CurrentUser() user: AuthUser, @Query('days') days?: string) {
    const d = Number(days);
    return this.dashboard.charts(user, ALLOWED_DAYS.includes(d) ? d : 30);
  }

  @Get('activity')
  @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW)
  activity(@CurrentUser() user: AuthUser) {
    return this.dashboard.activity(user);
  }
}

@Module({
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}

import { Controller, Get, Headers, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '@unitedlinkgroup/types';
import { BirthdaysService } from './birthdays.service';

@Controller('birthdays')
@UseGuards(JwtAuthGuard,RolesGuard)
export class BirthdaysController {
  constructor(private service: BirthdaysService) {}
  @Get('today')
  @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN,UserRole.MANAGER)
  today(@Request() req:any,@Headers('x-business-id') businessId?:string) { return this.service.today(req.user,businessId); }
}

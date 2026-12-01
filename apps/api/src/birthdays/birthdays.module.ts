import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { BirthdaysService } from './birthdays.service';
import { BirthdaysController } from './birthdays.controller';
import { BirthdayMailer } from './birthday-mailer';
@Module({imports:[NotificationsModule],controllers:[BirthdaysController],providers:[BirthdaysService,BirthdayMailer]})
export class BirthdaysModule {}

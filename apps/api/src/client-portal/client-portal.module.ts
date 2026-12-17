import {Module} from '@nestjs/common';
import {JwtModule} from '@nestjs/jwt';
import {UploadsModule} from '../uploads/uploads.module';
import {SmtpMailerService} from '../common/email/smtp-mailer.service';
import {ClientPortalController} from './client-portal.controller';
import {ClientPortalService} from './client-portal.service';
import {ClientPortalGuard} from './client-portal.guard';
@Module({imports:[JwtModule.register({}),UploadsModule],controllers:[ClientPortalController],providers:[ClientPortalService,ClientPortalGuard,SmtpMailerService]})
export class ClientPortalModule{}

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { OnboardingController } from './onboarding.controller';
import { OnboardingService } from './onboarding.service';
import { OnboardingMailer } from './onboarding-mailer';
@Module({imports:[JwtModule.register({})],controllers:[OnboardingController],providers:[OnboardingService,OnboardingMailer]})
export class OnboardingModule {}

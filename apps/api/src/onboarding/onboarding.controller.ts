import { Body, CallHandler, Controller, ExecutionContext, Get, Headers, Injectable, NestInterceptor, Param, Post, Request, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '@unitedlinkgroup/types';
import { OnboardingService } from './onboarding.service';
import { EmailOnboardingPdfDto, InviteOnboardingDto, OnboardingAnswersDto, OnboardingLoginDto } from './onboarding.dto';
@Injectable()
class PrivateRecordInterceptor implements NestInterceptor {intercept(context:ExecutionContext,next:CallHandler){const res=context.switchToHttp().getResponse();res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');return next.handle();}}
@Controller('onboarding')
@UseInterceptors(PrivateRecordInterceptor)
export class OnboardingController {
 constructor(private service:OnboardingService){}
 @Get('my-completed') @UseGuards(JwtAuthGuard)
 myCompleted(@Request() req:any){return this.service.myCompleted(req.user);}
 @Get('my-completed/:id/pdf') @UseGuards(JwtAuthGuard)
 async myCompletedPdf(@Request() req:any,@Param('id') id:string,@Res() res:Response){const data=await this.service.myCompletedPdf(req.user,id);res.type('application/pdf').setHeader('Content-Disposition','attachment; filename="completed-employment-record.pdf"');res.send(data);}
 @Get('admin') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.BUSINESS_ADMIN,UserRole.SUPER_ADMIN)
 list(@Request() req:any,@Headers('x-business-id') b?:string){return this.service.list(req.user,b);}
 @Post('admin/invite') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.BUSINESS_ADMIN,UserRole.SUPER_ADMIN)
 invite(@Request() req:any,@Body() dto:InviteOnboardingDto,@Headers('x-business-id') b?:string){return this.service.invite(req.user,dto,b);}
 @Post('admin/:id/reissue') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.BUSINESS_ADMIN,UserRole.SUPER_ADMIN)
 reissue(@Request() req:any,@Param('id') id:string,@Headers('x-business-id') b?:string){return this.service.reissue(req.user,id,b);}
 @Post('admin/:id/revoke') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.BUSINESS_ADMIN,UserRole.SUPER_ADMIN)
 revoke(@Request() req:any,@Param('id') id:string,@Headers('x-business-id') b?:string){return this.service.revoke(req.user,id,b);}
 @Get('admin/:id') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.BUSINESS_ADMIN,UserRole.SUPER_ADMIN)
 record(@Request() req:any,@Param('id') id:string,@Headers('x-business-id') b?:string){return this.service.adminRecord(req.user,id,b);}
 @Get('admin/:id/pdf') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.BUSINESS_ADMIN,UserRole.SUPER_ADMIN)
 async pdf(@Request() req:any,@Param('id') id:string,@Headers('x-business-id') b:string|undefined,@Res() res:Response){const data=await this.service.pdf(req.user,id,b);res.type('application/pdf').setHeader('Content-Disposition','attachment; filename="completed-employment-record.pdf"');res.send(data);}
 @Post('admin/:id/email-pdf') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.BUSINESS_ADMIN,UserRole.SUPER_ADMIN)
 emailPdf(@Request() req:any,@Param('id') id:string,@Body() dto:EmailOnboardingPdfDto,@Headers('x-business-id') b?:string){return this.service.emailPdf(req.user,id,dto.recipient,b);}
 @Post('login') @Throttle({default:{limit:5,ttl:60000}})
 login(@Body() dto:OnboardingLoginDto){return this.service.login(dto);}
 @Get('form') form(@Headers('authorization') auth?:string){return this.service.form(auth);}
 @Get('pages/:page') async page(@Param('page') page:string,@Headers('authorization') auth:string|undefined,@Res() res:Response){res.type('image/webp').send(await this.service.pageImage(Number(page),auth));}
 @Get('preview-pdf') async previewPdf(@Headers('authorization') auth:string|undefined,@Res() res:Response){res.type('application/pdf').send(await this.service.draftPdf(auth));}
 @Get('original') async original(@Headers('authorization') auth:string|undefined,@Res() res:Response){const data=await this.service.original(auth);res.type('application/pdf').setHeader('Content-Disposition','inline; filename="employment-packet.pdf"');res.send(data);}
 @Post('draft') draft(@Headers('authorization') auth:string|undefined,@Body() dto:OnboardingAnswersDto){return this.service.save(auth,dto,false);}
 @Post('submit') submit(@Headers('authorization') auth:string|undefined,@Body() dto:OnboardingAnswersDto){return this.service.save(auth,dto,true);}
}

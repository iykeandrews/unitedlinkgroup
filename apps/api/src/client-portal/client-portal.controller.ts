import {Body,CallHandler,Controller,ExecutionContext,Get,Headers,Injectable,NestInterceptor,Param,Patch,Post,Query,Request,Res,UseGuards,UseInterceptors,UsePipes,ValidationPipe} from '@nestjs/common';
import {Throttle} from '@nestjs/throttler';
import {pipeline} from 'stream/promises';
import {JwtAuthGuard} from '../auth/jwt-auth.guard';
import {RolesGuard} from '../auth/roles.guard';
import {Roles} from '../auth/roles.decorator';
import {UserRole} from '@unitedlinkgroup/types';
import {ClientPortalService} from './client-portal.service';
import {ClientPortalGuard,assertPortalOrigin} from './client-portal.guard';
import {CreatePortalAccountDto,UpdatePortalAccountDto,PortalLoginDto,PortalPasswordDto,PortalSettingsDto,PortalPublicationDto,PortalForgotPasswordDto,PortalResetPasswordDto} from './client-portal.dto';
import {UploadsService} from '../uploads/uploads.service';
@Injectable()
class PortalPrivacy implements NestInterceptor{intercept(context:ExecutionContext,next:CallHandler){const res=context.switchToHttp().getResponse();res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');return next.handle();}}
const cookieOptions={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict' as const,path:'/api/client-portal',maxAge:8*3600000};
@Controller('client-portal')
@UseInterceptors(PortalPrivacy)
@UsePipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}))
export class ClientPortalController{
 constructor(private service:ClientPortalService,private uploads:UploadsService){}
 @Get('provider/:id') provider(@Param('id') id:string){return this.service.provider(id);}
 @Post('login') @Throttle({default:{limit:6,ttl:60000}})
 async login(@Request() req:any,@Body() dto:PortalLoginDto,@Res({passthrough:true}) res:any){assertPortalOrigin(req);const result=await this.service.login(dto);res.cookie('client_portal_session',result.token,cookieOptions);return result.profile;}
 @Post('forgot-password') @Throttle({default:{limit:3,ttl:60000}})
 forgotPassword(@Request() req:any,@Body() dto:PortalForgotPasswordDto){assertPortalOrigin(req);return this.service.forgotPassword(dto);}
 @Post('reset-password') @Throttle({default:{limit:5,ttl:60000}})
 resetPassword(@Request() req:any,@Body() dto:PortalResetPasswordDto){assertPortalOrigin(req);return this.service.resetPassword(dto);}
 @Get('session') @UseGuards(ClientPortalGuard) session(@Request() req:any){return this.service.profile(req.portal);}
 @Post('password') @UseGuards(ClientPortalGuard) @Throttle({default:{limit:5,ttl:60000}})
 async password(@Request() req:any,@Body() dto:PortalPasswordDto,@Res({passthrough:true}) res:any){const result=await this.service.password(req.portal,dto);res.cookie('client_portal_session',result.token,cookieOptions);return result.profile;}
 @Post('logout') @UseGuards(ClientPortalGuard)
 async logout(@Request() req:any,@Res({passthrough:true}) res:any){await this.service.logout(req.portal);res.clearCookie('client_portal_session',{...cookieOptions,maxAge:undefined});return {ok:true};}
 @Get('overview') @UseGuards(ClientPortalGuard) overview(@Request() req:any){return this.service.overview(req.portal);}
 @Get('sites') @UseGuards(ClientPortalGuard) sites(@Request() req:any){return this.service.sites(req.portal);}
 @Get('attendance') @UseGuards(ClientPortalGuard) attendance(@Request() req:any,@Query() query:any){return this.service.attendance(req.portal,query);}
 @Get('attendance/export') @UseGuards(ClientPortalGuard)
 async attendanceExport(@Request() req:any,@Query() query:any,@Res() res:any){res.type('text/csv').setHeader('Content-Disposition','attachment; filename="attendance-report.csv"');res.send(await this.service.attendance(req.portal,query,true));}
 @Get('invoices') @UseGuards(ClientPortalGuard) invoices(@Request() req:any,@Query() query:any){return this.service.invoices(req.portal,query);}
 @Get('invoices/:id/pdf') @UseGuards(ClientPortalGuard)
 async invoicePdf(@Request() req:any,@Param('id') id:string,@Res() res:any){res.type('application/pdf').setHeader('Content-Disposition','attachment; filename="invoice.pdf"');res.send(await this.service.invoicePdf(req.portal,id));}
 @Get('incidents') @UseGuards(ClientPortalGuard) incidents(@Request() req:any,@Query() query:any){return this.service.incidents(req.portal,query);}
 @Get('incidents/:id') @UseGuards(ClientPortalGuard) incident(@Request() req:any,@Param('id') id:string){return this.service.incident(req.portal,id);}
 @Get('incidents/:id/pdf') @UseGuards(ClientPortalGuard)
 async incidentPdf(@Request() req:any,@Param('id') id:string,@Res() res:any){res.type('application/pdf').setHeader('Content-Disposition','attachment; filename="incident-report.pdf"');res.send(await this.service.incidentPdf(req.portal,id));}
 @Get('incidents/:id/photos/:index') @UseGuards(ClientPortalGuard)
 async photo(@Request() req:any,@Param('id') id:string,@Param('index') index:string,@Res() res:any){
 const file=await this.service.photo(req.portal,id,Number(index));res.type(file.mime).setHeader('Content-Disposition','inline; filename="incident-photo"');
 if(this.uploads.isS3Enabled()){const stored=await this.uploads.getStoredFileStream(file.key);await pipeline(stored.body as any,res);}else res.sendFile(this.uploads.getLocalFilePath(file.key));
 }
 @Get('admin/:clientId') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN)
 admin(@Request() req:any,@Param('clientId') id:string,@Headers('x-business-id') businessId?:string){return this.service.admin(req.user,id,businessId);}
 @Get('admin/:clientId/incidents') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN)
 adminIncidents(@Request() req:any,@Param('clientId') id:string,@Query() query:any,@Headers('x-business-id') businessId?:string){return this.service.adminIncidents(req.user,id,query,businessId);}
 @Patch('admin/:clientId/settings') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN)
 settings(@Request() req:any,@Param('clientId') id:string,@Body() dto:PortalSettingsDto,@Headers('x-business-id') businessId?:string){return this.service.settings(req.user,id,dto.enabled,businessId);}
 @Post('admin/:clientId/accounts') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN)
 createAccount(@Request() req:any,@Param('clientId') id:string,@Body() dto:CreatePortalAccountDto,@Headers('x-business-id') businessId?:string){return this.service.createAccount(req.user,id,dto,businessId);}
 @Patch('admin/:clientId/accounts/:accountId') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN)
 updateAccount(@Request() req:any,@Param('clientId') id:string,@Param('accountId') accountId:string,@Body() dto:UpdatePortalAccountDto,@Headers('x-business-id') businessId?:string){return this.service.updateAccount(req.user,id,accountId,dto,businessId);}
 @Post('admin/:clientId/accounts/:accountId/reset') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN)
 reset(@Request() req:any,@Param('clientId') id:string,@Param('accountId') accountId:string,@Headers('x-business-id') businessId?:string){return this.service.reset(req.user,id,accountId,false,businessId);}
 @Post('admin/:clientId/accounts/:accountId/invite') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN)
 invite(@Request() req:any,@Param('clientId') id:string,@Param('accountId') accountId:string,@Headers('x-business-id') businessId?:string){return this.service.reset(req.user,id,accountId,true,businessId);}
 @Patch('admin/:clientId/incidents/:incidentId') @UseGuards(JwtAuthGuard,RolesGuard) @Roles(UserRole.SUPER_ADMIN,UserRole.BUSINESS_ADMIN)
 publish(@Request() req:any,@Param('clientId') id:string,@Param('incidentId') incidentId:string,@Body() dto:PortalPublicationDto,@Headers('x-business-id') businessId?:string){return this.service.publish(req.user,id,incidentId,dto.visible,businessId);}
}

import {ArrayMaxSize,IsArray,IsBoolean,IsEmail,IsIn,IsOptional,IsString,IsUUID,MaxLength,MinLength} from 'class-validator';
import {PartialType} from '@nestjs/mapped-types';
export const PORTAL_PERMISSIONS=['attendance','invoices','incidents','exports'] as const;
export class CreatePortalAccountDto{
 @IsEmail() @MaxLength(254) email!:string;
 @IsString() @MinLength(2) @MaxLength(100) displayName!:string;
 @IsArray() @ArrayMaxSize(4) @IsIn(PORTAL_PERMISSIONS,{each:true}) permissions!:string[];
 @IsBoolean() allLocations!:boolean;
 @IsArray() @ArrayMaxSize(500) @IsUUID('all',{each:true}) locationIds!:string[];
}
export class UpdatePortalAccountDto extends PartialType(CreatePortalAccountDto){
 @IsOptional() @IsIn(['ACTIVE','SUSPENDED']) status?:string;
}
export class PortalLoginDto{
 @IsUUID() businessId!:string;
 @IsEmail() @MaxLength(254) email!:string;
 @IsString() @MinLength(1) @MaxLength(128) password!:string;
}
export class PortalPasswordDto{
 @IsString() @MaxLength(128) currentPassword!:string;
 @IsString() @MinLength(12) @MaxLength(128) newPassword!:string;
}
export class PortalSettingsDto{@IsBoolean() enabled!:boolean;}
export class PortalPublicationDto{@IsBoolean() visible!:boolean;}

export class PortalForgotPasswordDto{
 @IsUUID() businessId!:string;
 @IsEmail() @MaxLength(254) email!:string;
}
export class PortalResetPasswordDto{
 @IsString() @MinLength(20) @MaxLength(2048) token!:string;
 @IsString() @MinLength(12) @MaxLength(128) newPassword!:string;
}

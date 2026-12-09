import { IsEmail, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class InviteOnboardingDto {
 @IsOptional() @IsString() employeeId?:string;
 @IsString() @MaxLength(100) firstName!:string;
 @IsString() @MaxLength(100) lastName!:string;
 @IsOptional() @IsString() @MaxLength(100) middleName?:string;
 @IsOptional() @IsString() @MaxLength(40) phone?:string;
 @IsOptional() @IsString() @MaxLength(200) address?:string;
 @IsOptional() @IsString() @MaxLength(100) city?:string;
 @IsOptional() @IsString() @MaxLength(60) state?:string;
 @IsOptional() @IsString() @MaxLength(20) zip?:string;
 @IsOptional() @IsString() @MaxLength(120) position?:string;
 @IsOptional() @IsString() @MaxLength(80) desiredSalary?:string;
 @IsEmail() personalEmail!:string;
 @IsEmail() loginEmail!:string;
 @IsOptional() @IsString() @MinLength(12) @MaxLength(128) password?:string;
 @IsIn(['SPO_ARMED','SPO_UNARMED','SO']) formType!:string;
 @IsIn(['W2','CONTRACTOR_1099']) workerType!:string;
 @IsIn(['DC','MD','NONE']) taxForm!:string;
}
export class OnboardingLoginDto {
 @IsString() @MinLength(40) @MaxLength(100) token!:string;
 @IsEmail() email!:string;
 @IsString() @MaxLength(128) password!:string;
}
export class OnboardingAnswersDto {
 @IsObject() values!:Record<string,unknown>;
 @IsOptional() @IsString() @MaxLength(200) signatureName?:string;
 @IsOptional() @IsString() @MaxLength(400000) signatureData?:string;
}
export class EmailOnboardingPdfDto {
 @IsEmail() recipient!:string;
}

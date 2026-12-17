import {CanActivate,ExecutionContext,ForbiddenException,Injectable} from '@nestjs/common';
import {ClientPortalService} from './client-portal.service';
import {complaintOrigin} from '../conduct/complaint-origin';
export function assertPortalOrigin(req:any){
 if(['GET','HEAD','OPTIONS'].includes(req.method))return;
 if(req.headers?.['sec-fetch-site']==='cross-site')throw new ForbiddenException('Cross-site requests are not accepted');
 const origin=req.headers?.origin;
 if(origin){let valid=false;try{const url=new URL(origin);valid=url.origin===complaintOrigin()||(process.env.NODE_ENV!=='production'&&['localhost','127.0.0.1'].includes(url.hostname));}catch{}if(!valid)throw new ForbiddenException('This request did not originate from the client portal');}
}
@Injectable()
export class ClientPortalGuard implements CanActivate{
 constructor(private service:ClientPortalService){}
 async canActivate(context:ExecutionContext){const req=context.switchToHttp().getRequest();assertPortalOrigin(req);req.portal=await this.service.authenticate(req.headers.cookie);
 if(req.portal.mustChangePassword&&!['/client-portal/session','/client-portal/password','/client-portal/logout'].includes(String(req.path||req.url).split('?')[0]))throw new ForbiddenException({message:'Choose your own password before opening client reports.',code:'PASSWORD_CHANGE_REQUIRED'});
 return true;}
}

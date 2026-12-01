import { Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { readFileSync } from 'fs';
import { join } from 'path';
import { birthdayBusinessName, birthdayEmail } from './birthday-email';

@Injectable()
export class BirthdayMailer {
  prepare() {
    const env = (suffix: string) => process.env[`EMAIL_${suffix}`] || process.env[`INVOICE_${suffix}`] || '';
    const host = env('SMTP_HOST'), user = env('SMTP_USER'), pass = env('SMTP_PASS');
    if (!host || !user || !pass) throw new Error('Birthday email sender is not configured');
    const transport = nodemailer.createTransport({ host, port:Number(env('SMTP_PORT') || 465), secure:env('SMTP_SECURE') !== 'false', auth:{user,pass}, tls:{rejectUnauthorized:true,servername:host}, connectionTimeout:15000, socketTimeout:30000 });
    const artwork = readFileSync(join(__dirname, 'assets', 'birthday-celebration.gif'));
    const configuredFrom = env('FROM') || user;
    const senderAddress = configuredFrom.match(/<([^>]+)>/)?.[1] || configuredFrom;
    return {
      verify: () => transport.verify(),
      send: (to: string, firstName: string, business: string) => transport.sendMail({
        from:{name:birthdayBusinessName(business),address:senderAddress}, replyTo:env('REPLY_TO') || undefined, to,
        ...birthdayEmail(firstName, business),
        attachments:[{filename:'birthday-celebration.gif',content:artwork,contentType:'image/gif',cid:'birthday-celebration',contentDisposition:'inline'}],
      }),
      close: () => transport.close(),
    };
  }
}

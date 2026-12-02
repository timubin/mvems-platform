import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import * as handlebars from 'handlebars';

@Injectable()
export class EmailService {
  private transporter: nodemailer.Transporter | null = null;
  private readonly logger = new Logger('EmailService');

  constructor() {
    if (
      process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
    ) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_PORT === '465',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    }
  }

  async sendEmail(
    to: string,
    subject: string,
    templateName: string,
    context: Record<string, unknown>,
  ) {
    const html = this.getTemplate(templateName, context);

    if (!this.transporter) {
      this.logger.log(
        `[SMTP NOT CONFIGURED - LOGGED] To: ${to} | Subject: ${subject}`,
      );
      return false;
    }

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || '"MVEMS" <noreply@mvems.com>',
        to,
        subject,
        html,
      });

      this.logger.log(`Email sent to ${to}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}`, error);
      return false;
    }
  }

  private getTemplate(name: string, context: Record<string, unknown>): string {
    const templates: Record<string, string> = {
      welcome: '<h1>Welcome, {{name}}!</h1><p>Thanks for joining MVEMS.</p>',
      order_confirmation:
        '<h1>Order Confirmed!</h1><p>Your order ID is <strong>{{orderId}}</strong>. View your QR E-Tickets in your MVEMS Dashboard.</p>',
      vendor_status:
        '<h1>Vendor Application Update</h1><p>Your booth application for <strong>{{eventName}}</strong> has been updated to: <strong>{{status}}</strong>.</p>',
      event_broadcast: '<h2>{{eventTitle}}</h2><p>{{message}}</p>',
      password_reset:
        '<h1>Reset Your MVEMS Password</h1><p>Click the link below to set a new password (expires in 15 minutes):</p><p><a href="{{resetUrl}}">{{resetUrl}}</a></p><p>If you did not request this, you can safely ignore this email.</p>',
    };

    const source = templates[name] || '<p>{{message}}</p>';
    const template = handlebars.compile(source);
    return template(context);
  }
}

import nodemailer from 'nodemailer';
import { SMTP } from '../constants/index.js';
import { env } from './env.js';

export const sendEmail = async (options) => {
  const port = Number(env(SMTP.SMTP_PORT));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid SMTP port');
  }

  const transporter = nodemailer.createTransport({
    host: env(SMTP.SMTP_HOST),
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: {
      user: env(SMTP.SMTP_USER),
      pass: env(SMTP.SMTP_PASSWORD),
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });

  const result = await transporter.sendMail({
    from: env(SMTP.SMTP_FROM),
    ...options,
  });
  if (!result.accepted?.length) {
    throw new Error('SMTP did not accept the recipient');
  }
};

import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  console.warn('[WARN] JWT_SECRET is not set in production environment.');
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || process.env.POSTGRES_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-jwt-secret-change-in-production-visaguard-2026',
  encryptionKey: process.env.ENCRYPTION_KEY || 'dev-only-aes256-key-change-prod!',
  adminInviteKey: process.env.ADMIN_INVITE_KEY || '',
  cronSecret: process.env.CRON_SECRET || '',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'VisaGuard Alerts <alerts@visaguard.local>',
  },
  sendgridApiKey: process.env.SENDGRID_API_KEY || '',
};

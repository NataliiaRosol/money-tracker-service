// The product name, as on the frontend: in the emails' header, texts and footer
export const APP_NAME = 'Lavio';

// The shared demo user, created by jobs/demo.ts when DEMO_ENABLED=true
export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000002';
export const DEMO_USER_EMAIL = 'demo@example.com';
export const DEMO_USER_NAME = 'Demo User';

// Currencies we have exchange rates for
export const CURRENCIES = ['UAH', 'USD', 'EUR'] as const;
export type Currency = (typeof CURRENCIES)[number];

// Official NBU exchange rates (UAH per 1 unit of currency)
export const NBU_URL = 'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json';

// Brevo transactional email API
export const BREVO_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';

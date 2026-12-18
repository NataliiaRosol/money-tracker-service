// The product name, as on the frontend: in the emails' header, texts and footer
export const APP_NAME = 'Lavio';

// Currencies we have exchange rates for
export const CURRENCIES = ['UAH', 'USD', 'EUR'] as const;
export type Currency = (typeof CURRENCIES)[number];

// Official NBU exchange rates (UAH per 1 unit of currency)
export const NBU_URL = 'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json';

// Brevo transactional email API
export const BREVO_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';

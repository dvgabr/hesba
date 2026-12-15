/**
 * Where a problem report goes.
 *
 * One place to change: the WhatsApp number the button opens and the email the
 * mail button uses. Both are the support contact the owner gave for reports.
 */
export const SUPPORT_WHATSAPP = '201120223494';

export const SUPPORT_EMAIL = 'ahmdgabrr@gmail.com';

/** `wa.me` wants digits only, with the country code and no `+`. */
export function whatsappDigits(phone: string = SUPPORT_WHATSAPP): string {
  return phone.replace(/[^\d]/g, '');
}

export function supportEmail(): string | undefined {
  const email = SUPPORT_EMAIL.trim();
  return email.length > 0 ? email : undefined;
}

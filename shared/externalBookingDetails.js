export const externalCommunicationChannels = ['PHONE', 'WHATSAPP', 'EMAIL'];

// Private service-delivery preferences do not constitute marketing consent.
export function normalizeExternalBookingDetails(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_EXTERNAL_DETAILS', 'Use valid external booking details.');
  const text = (key, max) => {
    const value = input[key] ?? '';
    if (typeof value !== 'string' || value.trim().length > max) fail('INVALID_EXTERNAL_DETAILS', `Use a valid ${key} up to ${max} characters.`);
    return value.trim();
  };
  const customerPhone = text('customerPhone', 40).replace(/[\s()-]/g, '');
  if (customerPhone && !/^\+[1-9]\d{7,14}$/.test(customerPhone)) fail('INVALID_EXTERNAL_PHONE', 'Use an international phone number with country code, or leave it blank.');
  const customerEmail = text('customerEmail', 254);
  if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) fail('INVALID_EXTERNAL_EMAIL', 'Use a valid customer email address, or leave it blank.');
  const customerType = input.customerType ?? 'INDIVIDUAL';
  if (!['INDIVIDUAL', 'COMPANY'].includes(customerType)) fail('INVALID_CUSTOMER_TYPE', 'Choose Individual or Company.');
  const preferences = input.communicationPreferences ?? [];
  if (!Array.isArray(preferences) || preferences.length > 3 || preferences.some(value => !externalCommunicationChannels.includes(value))) fail('INVALID_COMMUNICATION_PREFERENCE', 'Choose phone, WhatsApp or email communication.');
  const venueMapUrl = text('venueMapUrl', 1000);
  if (venueMapUrl) {
    try {
      const parsed = new URL(venueMapUrl);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error();
    } catch { fail('INVALID_VENUE_MAP_URL', 'Use an HTTPS venue map link without embedded credentials.'); }
  }
  return {
    customerName: text('customerName', 160), customerPhone, customerEmail,
    customerType, companyName: text('companyName', 160),
    communicationPreferences: [...new Set(preferences)],
    eventType: text('eventType', 100), location: text('location', 500),
    venueName: text('venueName', 160), venueMapUrl,
    specialInstructions: text('specialInstructions', 1000),
    referralName: text('referralName', 160),
    notes: text('notes', 1000), reference: text('reference', 160),
  };
}

function fail(code, message) {
  throw Object.assign(new Error(message), { code, statusCode: 400 });
}

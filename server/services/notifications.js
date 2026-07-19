// Optional SMS/WhatsApp fallback for donors who aren't online in the app.
// Fully optional: if TWILIO_* env vars are not set, this just logs instead
// of sending, so it never breaks your demo if you haven't set up Twilio.
//
// To actually enable it:
//   1. npm install twilio   (in /server)
//   2. Create a free trial account at twilio.com, verify your test phone number
//   3. Set these in server/.env:
//        TWILIO_ACCOUNT_SID=...
//        TWILIO_AUTH_TOKEN=...
//        TWILIO_FROM_NUMBER=+1xxxxxxxxxx        (SMS)
//        TWILIO_WHATSAPP_FROM=whatsapp:+14155238886   (Twilio sandbox WhatsApp number)
//   4. Uncomment the twilio import + client lines below

const TWILIO_ENABLED = !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);

// let client = null;
// if (TWILIO_ENABLED) {
//   const twilio = (await import('twilio')).default;
//   client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
// }

export const sendSmsAlert = async (toPhone, message) => {
  if (!TWILIO_ENABLED) {
    console.log(`[SMS-fallback] (Twilio not configured, skipping) Would send to ${toPhone}: "${message}"`);
    return { skipped: true };
  }
  try {
    // const result = await client.messages.create({
    //   body: message,
    //   from: process.env.TWILIO_FROM_NUMBER,
    //   to: toPhone
    // });
    // return result;
    console.log('[SMS] Twilio configured but send call is commented out — uncomment in notifications.js');
    return { skipped: true };
  } catch (error) {
    console.error('[SMS] Failed to send:', error.message);
    return { error: error.message };
  }
};

export const sendWhatsAppAlert = async (toPhone, message) => {
  if (!TWILIO_ENABLED) {
    console.log(`[WhatsApp-fallback] (Twilio not configured, skipping) Would send to ${toPhone}: "${message}"`);
    return { skipped: true };
  }
  try {
    // const result = await client.messages.create({
    //   body: message,
    //   from: process.env.TWILIO_WHATSAPP_FROM,
    //   to: `whatsapp:${toPhone}`
    // });
    // return result;
    console.log('[WhatsApp] Twilio configured but send call is commented out — uncomment in notifications.js');
    return { skipped: true };
  } catch (error) {
    console.error('[WhatsApp] Failed to send:', error.message);
    return { error: error.message };
  }
};

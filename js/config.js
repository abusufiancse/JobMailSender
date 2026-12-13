/**
 * JobMail — Application Configuration & Locked Email Template
 * All template fields are frozen to prevent accidental modification at runtime.
 */

export const APP_CONFIG = Object.freeze({
  appName: 'JobMail',
  version: '1.0.0',

  // Google OAuth 2.0 & Gmail API configuration (minimal send-only scope)
  oauthScope: 'https://www.googleapis.com/auth/gmail.send',
  gmailSendEndpoint: 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
  tokenInfoEndpoint: 'https://oauth2.googleapis.com/tokeninfo',
  tokenExpiryBufferMs: 60 * 1000, // Treat token as expired 60s before actual expiry

  // IndexedDB configuration for local browser-only CV storage
  idbName: 'JobMailDB',
  idbVersion: 1,
  idbCvStore: 'cvFiles',
  idbCvKey: 'primary_cv',

  // Default bundled resume PDF in assets/
  defaultCvAsset: Object.freeze({
    path: './assets/Mobile_Application_Developer_Abu_Sufian_Resume.pdf',
    filename: 'Mobile_Application_Developer_Abu_Sufian_Resume.pdf',
  }),

  // LocalStorage keys for non-sensitive settings & send history
  storageKeys: Object.freeze({
    clientId: 'jobmail_google_client_id',
    maxCvSizeMb: 'jobmail_max_cv_size_mb',
    activityHistory: 'jobmail_activity_history',
    defaultCvDismissed: 'jobmail_default_cv_dismissed',
  }),

  // File & history limits
  defaultMaxCvSizeMb: 10,
  allowedMaxCvSizeOptionsMb: Object.freeze([5, 10, 15, 18]),
  maxHistoryItems: 50,
});

export const EMAIL_TEMPLATE = Object.freeze({
  subject: 'Application for Mobile Application Developer – Abu Sufian',

  paragraphs: Object.freeze([
    'Dear Hiring Manager,',
    'I am writing to apply for the Flutter Developer position. I have 3+ years of professional experience in Flutter and Dart, with hands-on expertise in Riverpod, BLoC, GetX, REST APIs, Firebase, Clean Architecture, and Repository Pattern.',
    'I have developed and maintained production applications across e-commerce, healthcare, e-learning, and enterprise QMS domains, with experience in API integration, offline-first architecture, secure authentication, and performance optimization.',
    'I am passionate about building scalable, high-quality mobile applications and continuously improving my development skills.',
    'Please find my CV attached for your consideration. I would appreciate the opportunity to discuss how my experience could contribute to your team.',
    'Kind regards,',
  ]),

  signature: Object.freeze({
    name: 'Abu Sufian',
    role: 'Mobile Application Developer',
    email: 'md.abusufiansobuj@gmail.com',
    phone: '+880 1303 193582',
  }),

  plainText: [
    'Dear Hiring Manager,',
    '',
    'I am writing to apply for the Flutter Developer position. I have 3+ years of professional experience in Flutter and Dart, with hands-on expertise in Riverpod, BLoC, GetX, REST APIs, Firebase, Clean Architecture, and Repository Pattern.',
    '',
    'I have developed and maintained production applications across e-commerce, healthcare, e-learning, and enterprise QMS domains, with experience in API integration, offline-first architecture, secure authentication, and performance optimization.',
    '',
    'I am passionate about building scalable, high-quality mobile applications and continuously improving my development skills.',
    '',
    'Please find my CV attached for your consideration. I would appreciate the opportunity to discuss how my experience could contribute to your team.',
    '',
    'Kind regards,',
    '',
    'Abu Sufian',
    'Mobile Application Developer',
    'Email: md.abusufiansobuj@gmail.com',
    'Phone: +880 1303 193582',
  ].join('\r\n'),

  htmlBody: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
  </head>
  <body style="margin:0;padding:0;background-color:#ffffff;color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;">
    <div style="max-width:640px;padding:8px 0;">
      <p style="margin:0 0 14px 0;">Dear Hiring Manager,</p>
      <p style="margin:0 0 14px 0;">I am writing to apply for the Flutter Developer position. I have 3+ years of professional experience in Flutter and Dart, with hands-on expertise in Riverpod, BLoC, GetX, REST APIs, Firebase, Clean Architecture, and Repository Pattern.</p>
      <p style="margin:0 0 14px 0;">I have developed and maintained production applications across e-commerce, healthcare, e-learning, and enterprise QMS domains, with experience in API integration, offline-first architecture, secure authentication, and performance optimization.</p>
      <p style="margin:0 0 14px 0;">I am passionate about building scalable, high-quality mobile applications and continuously improving my development skills.</p>
      <p style="margin:0 0 18px 0;">Please find my CV attached for your consideration. I would appreciate the opportunity to discuss how my experience could contribute to your team.</p>
      <p style="margin:0 0 16px 0;">Kind regards,</p>
      <div style="padding-top:12px;border-top:1px solid #e2e8f0;color:#334155;font-size:14px;line-height:1.55;">
        <div style="font-weight:600;color:#0f172a;">Abu Sufian</div>
        <div>Mobile Application Developer</div>
        <div>Email: <a href="mailto:md.abusufiansobuj@gmail.com" style="color:#2563eb;text-decoration:none;">md.abusufiansobuj@gmail.com</a></div>
        <div>Phone: <a href="tel:+8801303193582" style="color:#2563eb;text-decoration:none;">+880 1303 193582</a></div>
      </div>
    </div>
  </body>
</html>`,
});

/**
 * JobMail — Utility Helpers
 * Email validation, PDF binary validation, formatting, and RFC 2822 MIME encoding.
 */

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

const GOOGLE_CLIENT_ID_REGEX = /^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/;

/**
 * Validate a single email address and prevent header injection characters.
 * @param {string} value
 * @returns {{ valid: boolean, email: string, error: string }}
 */
export function validateEmail(value) {
  const email = String(value || '').trim();
  if (!email) {
    return { valid: false, email: '', error: 'Please enter a recruiter email address.' };
  }
  if (/[\r\n]/.test(email)) {
    return { valid: false, email, error: 'Email address contains invalid line breaks.' };
  }
  if (email.includes(',') || email.includes(';')) {
    return { valid: false, email, error: 'Enter one recruiter email address at a time.' };
  }
  if (email.length > 254 || !EMAIL_REGEX.test(email)) {
    return { valid: false, email, error: 'Enter a valid email address (for example, recruiter@company.com).' };
  }
  return { valid: true, email, error: '' };
}

/**
 * Validate Google OAuth Web Client ID format.
 * @param {string} value
 * @returns {{ valid: boolean, clientId: string, error: string }}
 */
export function validateGoogleClientId(value) {
  const clientId = String(value || '').trim();
  if (!clientId) {
    return { valid: false, clientId: '', error: 'Please enter your Google OAuth Client ID.' };
  }
  if (!GOOGLE_CLIENT_ID_REGEX.test(clientId)) {
    return {
      valid: false,
      clientId,
      error: 'Client ID must end with ".apps.googleusercontent.com" (Web Application Client ID).',
    };
  }
  return { valid: true, clientId, error: '' };
}

/**
 * Validate that a selected file is a real PDF within the configured size limit.
 * Checks filename extension, MIME type, size bounds, and %PDF- magic header bytes.
 * @param {File} file
 * @param {number} maxSizeMb
 * @returns {Promise<{ valid: boolean, error: string }>}
 */
export async function validatePdfFile(file, maxSizeMb) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }

  const maxBytes = maxSizeMb * 1024 * 1024;
  const lowerName = (file.name || '').toLowerCase();
  const hasPdfExt = lowerName.endsWith('.pdf');
  const hasPdfMime = file.type === 'application/pdf' || file.type === '';

  if (!hasPdfExt || !hasPdfMime) {
    return { valid: false, error: 'Only PDF files (.pdf) are accepted for your CV.' };
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected PDF file appears to be empty.' };
  }

  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `PDF exceeds the ${maxSizeMb} MB limit (selected file is ${formatFileSize(file.size)}).`,
    };
  }

  // Verify the PDF magic header (%PDF-) in the first 5 bytes
  try {
    const headerSlice = await file.slice(0, 5).arrayBuffer();
    const bytes = new Uint8Array(headerSlice);
    const isPdfSignature =
      bytes.length === 5 &&
      bytes[0] === 0x25 && // %
      bytes[1] === 0x50 && // P
      bytes[2] === 0x44 && // D
      bytes[3] === 0x46 && // F
      bytes[4] === 0x2d; // -

    if (!isPdfSignature) {
      return {
        valid: false,
        error: 'This file does not appear to be a valid PDF document (invalid PDF header).',
      };
    }
  } catch {
    return { valid: false, error: 'Unable to read the selected PDF file.' };
  }

  return { valid: true, error: '' };
}

/**
 * Format bytes into human-readable file size.
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 100 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

/**
 * Format an ISO timestamp or epoch ms into a clean local date/time string.
 * @param {number|string} timestamp
 * @returns {string}
 */
export function formatDateTime(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Format remaining seconds into a compact countdown string (e.g., "42m remaining").
 * @param {number} remainingMs
 * @returns {string}
 */
export function formatRemainingDuration(remainingMs) {
  if (remainingMs <= 0) return 'Session expired';
  const totalMinutes = Math.ceil(remainingMs / 60000);
  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return mins > 0 ? `${hours}h ${mins}m remaining` : `${hours}h remaining`;
  }
  return `${totalMinutes}m remaining`;
}

/**
 * Sanitize an attachment filename for safe MIME Content-Disposition headers.
 * Removes control chars, quotes, path separators, and non-ASCII characters.
 * @param {string} filename
 * @returns {string}
 */
export function sanitizeAttachmentFilename(filename) {
  const base = String(filename || 'Resume.pdf')
    .replace(/[\r\n\t"]/g, '')
    .replace(/[/\\]+/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .trim();

  if (!base) return 'Resume.pdf';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

/**
 * Convert a Uint8Array into standard Base64 without blowing the JS call stack.
 * Processes bytes in multiples of 3 so chunks concatenate cleanly without mid-stream padding.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function uint8ArrayToBase64(bytes) {
  const chunkSize = 0x5fff; // 24,575 -> adjust to multiple of 3: 24,576 (0x6000)
  const safeChunk = 24576; // 24576 % 3 === 0
  let result = '';

  for (let offset = 0; offset < bytes.length; offset += safeChunk) {
    const slice = bytes.subarray(offset, Math.min(offset + safeChunk, bytes.length));
    let binary = '';
    for (let i = 0; i < slice.length; i += 1) {
      binary += String.fromCharCode(slice[i]);
    }
    result += btoa(binary);
  }

  // Silence unused variable warning if linted strictly
  void chunkSize;
  return result;
}

/**
 * Encode a UTF-8 string into standard Base64.
 * @param {string} str
 * @returns {string}
 */
export function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  return uint8ArrayToBase64(bytes);
}

/**
 * Encode a Uint8Array into Base64 URL-safe format (RFC 4648 §5) required by Gmail API.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function uint8ArrayToBase64Url(bytes) {
  return uint8ArrayToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Wrap a Base64 string into 76-character CRLF-delimited lines per RFC 2045.
 * @param {string} base64
 * @returns {string}
 */
export function wrapBase64Lines(base64) {
  const lines = [];
  for (let i = 0; i < base64.length; i += 76) {
    lines.push(base64.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

/**
 * Encode a MIME header value using RFC 2047 UTF-8 Base64 encoding when non-ASCII chars exist
 * (ensures characters like the en-dash "–" render reliably in all email clients).
 * @param {string} value
 * @returns {string}
 */
export function encodeMimeHeader(value) {
  const clean = String(value || '').replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${utf8ToBase64(clean)}?=`;
}

/**
 * Generate a collision-resistant MIME boundary token.
 * @param {string} prefix
 * @returns {string}
 */
function createBoundary(prefix) {
  const randomBytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i += 1) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `=_JobMail_${prefix}_${hex}`;
}

/**
 * Build a complete RFC 2822 / MIME multipart/mixed email with:
 * - multipart/alternative (plain-text + HTML body)
 * - PDF binary attachment
 * Returns a Base64 URL-safe encoded string ready for Gmail API's `raw` field.
 *
 * @param {{
 *   to: string,
 *   subject: string,
 *   plainText: string,
 *   htmlBody: string,
 *   attachmentFilename: string,
 *   attachmentBytes: Uint8Array,
 * }} params
 * @returns {string}
 */
export function buildMimeMessageBase64Url({
  to,
  subject,
  plainText,
  htmlBody,
  attachmentFilename,
  attachmentBytes,
}) {
  const emailCheck = validateEmail(to);
  if (!emailCheck.valid) {
    throw new Error(emailCheck.error);
  }
  if (!(attachmentBytes instanceof Uint8Array) || attachmentBytes.byteLength === 0) {
    throw new Error('CV attachment binary data is missing or empty.');
  }

  const mixedBoundary = createBoundary('Mixed');
  const altBoundary = createBoundary('Alt');
  const safeFilename = sanitizeAttachmentFilename(attachmentFilename);
  const encodedSubject = encodeMimeHeader(subject);

  const plainBase64 = wrapBase64Lines(utf8ToBase64(plainText));
  const htmlBase64 = wrapBase64Lines(utf8ToBase64(htmlBody));
  const pdfBase64 = wrapBase64Lines(uint8ArrayToBase64(attachmentBytes));

  const mimeLines = [
    `To: ${emailCheck.email}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    '',
    `--${mixedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    plainBase64,
    '',
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    htmlBase64,
    '',
    `--${altBoundary}--`,
    '',
    `--${mixedBoundary}`,
    `Content-Type: application/pdf; name="${safeFilename}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${safeFilename}"`,
    '',
    pdfBase64,
    '',
    `--${mixedBoundary}--`,
    '',
  ];

  const mimeString = mimeLines.join('\r\n');
  const mimeBytes = new TextEncoder().encode(mimeString);
  return uint8ArrayToBase64Url(mimeBytes);
}

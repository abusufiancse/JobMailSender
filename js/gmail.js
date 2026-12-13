/**
 * JobMail — Google Identity Services (OAuth 2.0) & Gmail API Client
 *
 * Security notes:
 * - Access tokens are stored strictly in JavaScript closure memory (never in LocalStorage/SessionStorage).
 * - Requests only the minimal scope: https://www.googleapis.com/auth/gmail.send
 * - No client secret is ever used or stored.
 */

import { APP_CONFIG, EMAIL_TEMPLATE } from './config.js';
import { buildMimeMessageBase64Url } from './utils.js';

// Strictly in-memory OAuth state (cleared on page reload, expiry, or disconnect)
let accessToken = null;
let tokenExpiresAt = 0;
let connectedEmail = null;
let activeClientId = '';
let tokenClient = null;
let tokenClientClientId = '';
let pendingAuthCallbacks = null;
let stateListeners = [];

/**
 * Subscribe to Gmail connection state changes.
 * @param {(state: { connected: boolean, expired: boolean, email: string | null, expiresAt: number, remainingMs: number }) => void} listener
 * @returns {() => void}
 */
export function onAuthStateChange(listener) {
  stateListeners.push(listener);
  return () => {
    stateListeners = stateListeners.filter((fn) => fn !== listener);
  };
}

function notifyAuthState() {
  const snapshot = getConnectionState();
  for (const listener of stateListeners) {
    try {
      listener(snapshot);
    } catch {
      // Isolate listener errors
    }
  }
}

/**
 * Configure the active Google OAuth Web Client ID.
 * Resets existing token client if the Client ID changed.
 * @param {string} clientId
 */
export function setGoogleClientId(clientId) {
  const clean = String(clientId || '').trim();
  if (clean !== activeClientId) {
    activeClientId = clean;
    if (clean !== tokenClientClientId) {
      tokenClient = null;
      tokenClientClientId = '';
    }
    if (!clean) {
      clearMemorySession();
    }
  }
}

/**
 * Get the currently configured Client ID.
 * @returns {string}
 */
export function getGoogleClientId() {
  return activeClientId;
}

/**
 * Inspect current in-memory connection state.
 * @returns {{ connected: boolean, expired: boolean, email: string | null, expiresAt: number, remainingMs: number }}
 */
export function getConnectionState() {
  const now = Date.now();
  const hasToken = Boolean(accessToken);
  const remainingMs = hasToken ? Math.max(0, tokenExpiresAt - now) : 0;
  const expired = hasToken && now >= tokenExpiresAt - APP_CONFIG.tokenExpiryBufferMs;
  const connected = hasToken && !expired;

  return {
    connected,
    expired,
    email: connected ? connectedEmail : null,
    expiresAt: connected ? tokenExpiresAt : 0,
    remainingMs: connected ? remainingMs : 0,
  };
}

/**
 * Clear in-memory token without revoking remotely.
 */
export function clearMemorySession() {
  accessToken = null;
  tokenExpiresAt = 0;
  connectedEmail = null;
  notifyAuthState();
}

/**
 * Wait briefly for the Google Identity Services script to finish loading if deferred.
 * @param {number} timeoutMs
 * @returns {Promise<boolean>}
 */
function waitForGoogleIdentityServices(timeoutMs = 5000) {
  if (typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        window.clearInterval(timer);
        resolve(true);
        return;
      }
      if (Date.now() - startedAt >= timeoutMs) {
        window.clearInterval(timer);
        resolve(false);
      }
    }, 100);
  });
}

/**
 * Attempt to read the connected account email via Google's tokeninfo endpoint if available.
 * Note: Under the minimal `gmail.send` scope, Google may omit the `email` claim; fail silently when unavailable.
 * @param {string} token
 * @returns {Promise<string | null>}
 */
async function tryFetchTokenEmail(token) {
  try {
    const response = await fetch(
      `${APP_CONFIG.tokenInfoEndpoint}?access_token=${encodeURIComponent(token)}`,
      { method: 'GET' }
    );
    if (!response.ok) return null;
    const data = await response.json();
    if (data && typeof data.email === 'string' && data.email.includes('@')) {
      return data.email;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Map Google Identity Services error codes into clear user-facing messages.
 * @param {any} err
 * @returns {string}
 */
function mapOAuthErrorMessage(err) {
  const code = String(err?.type || err?.error || '').toLowerCase();
  const detail = String(err?.error_description || err?.message || '').trim();

  if (code === 'popup_closed') {
    return 'Google sign-in popup was closed before completing authorization.';
  }
  if (code === 'popup_failed_to_open') {
    return 'Unable to open the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'access_denied') {
    return 'Gmail permission was denied. Grant send permission to send job applications.';
  }
  if (code === 'invalid_client' || detail.toLowerCase().includes('client')) {
    return 'Invalid Google OAuth Client ID. Verify your Web Application Client ID in Settings.';
  }
  if (detail) {
    return `Google authorization failed: ${detail}`;
  }
  return 'Could not connect to Gmail. Check your OAuth Client ID, Authorized JavaScript Origin, and network connection.';
}

/**
 * Initialize or reuse the GIS Token Client and launch the OAuth 2.0 popup flow.
 * Must be triggered by an explicit user click.
 * @param {{ prompt?: '' | 'consent' | 'select_account' }} [options]
 * @returns {Promise<{ email: string | null, expiresAt: number }>}
 */
export async function connectGmail(options = {}) {
  if (!activeClientId) {
    throw new Error('Configure your Google OAuth Client ID in Settings before connecting Gmail.');
  }

  const gisReady = await waitForGoogleIdentityServices();
  if (!gisReady || !window.google?.accounts?.oauth2) {
    throw new Error(
      'Google Identity Services script failed to load. Check your internet connection or disable script blockers for accounts.google.com.'
    );
  }

  if (pendingAuthCallbacks) {
    throw new Error('A Google sign-in window is already open. Complete or close it before retrying.');
  }

  return new Promise((resolve, reject) => {
    pendingAuthCallbacks = { resolve, reject };

    try {
      if (!tokenClient || tokenClientClientId !== activeClientId) {
        tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: activeClientId,
          scope: APP_CONFIG.oauthScope,
          callback: async (tokenResponse) => {
            const callbacks = pendingAuthCallbacks;
            pendingAuthCallbacks = null;

            if (!tokenResponse || tokenResponse.error) {
              clearMemorySession();
              if (callbacks) {
                callbacks.reject(new Error(mapOAuthErrorMessage(tokenResponse)));
              }
              return;
            }

            if (!tokenResponse.access_token) {
              clearMemorySession();
              if (callbacks) {
                callbacks.reject(new Error('Google did not return an access token.'));
              }
              return;
            }

            // Confirm the granted scope includes gmail.send
            const grantedScope = String(tokenResponse.scope || '');
            if (grantedScope && !grantedScope.includes(APP_CONFIG.oauthScope)) {
              clearMemorySession();
              if (callbacks) {
                callbacks.reject(
                  new Error('Required Gmail send permission was not granted. Please reconnect and allow sending email.')
                );
              }
              return;
            }

            const expiresInSec = Number(tokenResponse.expires_in) || 3599;
            accessToken = tokenResponse.access_token;
            tokenExpiresAt = Date.now() + expiresInSec * 1000;
            connectedEmail = await tryFetchTokenEmail(accessToken);

            notifyAuthState();
            if (callbacks) {
              callbacks.resolve({ email: connectedEmail, expiresAt: tokenExpiresAt });
            }
          },
          error_callback: (error) => {
            const callbacks = pendingAuthCallbacks;
            pendingAuthCallbacks = null;
            if (callbacks) {
              callbacks.reject(new Error(mapOAuthErrorMessage(error)));
            }
          },
        });
        tokenClientClientId = activeClientId;
      }

      tokenClient.requestAccessToken({
        prompt: options.prompt ?? 'select_account',
      });
    } catch (error) {
      pendingAuthCallbacks = null;
      reject(new Error(mapOAuthErrorMessage(error)));
    }
  });
}

/**
 * Revoke the current access token (if available) and clear in-memory session state.
 * @returns {Promise<void>}
 */
export async function disconnectGmail() {
  const tokenToRevoke = accessToken;
  clearMemorySession();

  if (tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
    await new Promise((resolve) => {
      try {
        window.google.accounts.oauth2.revoke(tokenToRevoke, () => resolve());
      } catch {
        resolve();
      }
    });
  }
}

/**
 * Parse Gmail API error responses into actionable, safe user-facing error messages.
 * @param {number} status
 * @param {any} payload
 * @returns {string}
 */
function mapGmailApiError(status, payload) {
  const apiMessage = String(payload?.error?.message || '').trim();
  const reason = String(payload?.error?.errors?.[0]?.reason || '').toLowerCase();

  if (status === 401) {
    return 'Your Gmail authorization token has expired. Please reconnect Gmail and try again.';
  }
  if (status === 403) {
    if (reason.includes('accessnotconfigured') || apiMessage.toLowerCase().includes('not been used')) {
      return 'The Gmail API is not enabled in your Google Cloud project. Enable Gmail API in Google Cloud Console and retry.';
    }
    if (reason.includes('insufficientpermissions')) {
      return 'Insufficient Gmail permissions. Disconnect and reconnect Gmail to grant send permission.';
    }
    return apiMessage || 'Gmail rejected the request (403 Forbidden). Check Gmail API access in Google Cloud Console.';
  }
  if (status === 413) {
    return 'The email and CV attachment exceed Gmail’s maximum message size limit (25 MB encoded). Upload a smaller PDF.';
  }
  if (status === 429) {
    return 'Gmail sending rate limit reached. Please wait a moment before trying again.';
  }
  if (status >= 500) {
    return 'Gmail is temporarily unavailable. Please try again in a few moments.';
  }
  return apiMessage || `Gmail API returned an unexpected error (HTTP ${status}).`;
}

/**
 * Construct and send the predefined job application email with PDF CV attached via Gmail API.
 * Strictly confirms HTTP 200 OK + valid Gmail message ID before resolving.
 *
 * @param {{
 *   recipientEmail: string,
 *   cvRecord: { filename: string, buffer: ArrayBuffer, size: number },
 * }} params
 * @returns {Promise<{ id: string, threadId: string }>}
 */
export async function sendApplicationEmail({ recipientEmail, cvRecord }) {
  const state = getConnectionState();
  if (!accessToken || !state.connected) {
    if (state.expired) {
      clearMemorySession();
      throw new Error('Your Gmail session has expired. Please reconnect Gmail before sending.');
    }
    throw new Error('Gmail is not connected. Click "Connect Gmail" before sending.');
  }

  if (!cvRecord || !(cvRecord.buffer instanceof ArrayBuffer) || cvRecord.buffer.byteLength === 0) {
    throw new Error('No CV PDF is available in local storage. Please upload your CV first.');
  }

  const attachmentBytes = new Uint8Array(cvRecord.buffer);
  const raw = buildMimeMessageBase64Url({
    to: recipientEmail,
    subject: EMAIL_TEMPLATE.subject,
    plainText: EMAIL_TEMPLATE.plainText,
    htmlBody: EMAIL_TEMPLATE.htmlBody,
    attachmentFilename: cvRecord.filename,
    attachmentBytes,
  });

  let response;
  try {
    response = await fetch(APP_CONFIG.gmailSendEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });
  } catch {
    throw new Error('Network error while contacting Gmail. Check your internet connection and try again.');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearMemorySession();
    }
    throw new Error(mapGmailApiError(response.status, data));
  }

  if (!data || typeof data.id !== 'string' || !data.id.trim()) {
    throw new Error('Gmail did not return a confirmed message ID. Please verify in your Gmail Sent folder.');
  }

  return {
    id: data.id,
    threadId: typeof data.threadId === 'string' ? data.threadId : '',
  };
}

/**
 * Re-check token expiry periodically so the UI reflects expired sessions proactively.
 */
export function checkTokenExpiry() {
  if (accessToken && Date.now() >= tokenExpiresAt - APP_CONFIG.tokenExpiryBufferMs) {
    clearMemorySession();
    return true;
  }
  return false;
}

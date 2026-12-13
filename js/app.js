/**
 * JobMail — Main Application Controller
 * Coordinates UI state, safe DOM rendering, IndexedDB CV management,
 * Google OAuth connection, confirmation modals, and Gmail sending workflow.
 */

import { APP_CONFIG, EMAIL_TEMPLATE } from './config.js';
import {
  saveCvToIndexedDb,
  loadCvFromIndexedDb,
  deleteCvFromIndexedDb,
  loadDefaultCvFromAssets,
  isDefaultCvDismissed,
  setDefaultCvDismissed,
  getSavedClientId,
  setSavedClientId,
  getMaxCvSizeMb,
  setMaxCvSizeMb,
  loadActivityHistory,
  appendActivityEntry,
  clearActivityHistory,
} from './storage.js';
import {
  setGoogleClientId,
  getGoogleClientId,
  getConnectionState,
  onAuthStateChange,
  connectGmail,
  disconnectGmail,
  sendApplicationEmail,
  checkTokenExpiry,
} from './gmail.js';
import {
  validateEmail,
  validateGoogleClientId,
  validatePdfFile,
  formatFileSize,
  formatDateTime,
  formatRemainingDuration,
} from './utils.js';

const PAGE_TITLES = Object.freeze({
  dashboard: 'Dashboard',
  settings: 'Settings',
  about: 'About',
});

const appState = {
  activeView: 'dashboard',
  previewMode: 'html', // 'html' | 'plain'
  activityFilter: 'all', // 'all' | 'success' | 'failed'
  cvRecord: null,
  activityHistory: [],
  maxCvSizeMb: APP_CONFIG.defaultMaxCvSizeMb,
  isSending: false,
  isConnecting: false,
  pendingConfirmAction: null,
};

/** @type {Record<string, HTMLElement | null>} */
const dom = {};

function cacheDomElements() {
  const ids = [
    'sidebar',
    'sidebarBackdrop',
    'openSidebarBtn',
    'closeSidebarBtn',
    'sidebarAccountStatus',
    'sidebarTokenExpiry',
    'sidebarAuthBtn',
    'pageTitle',
    'headerStatusIcon',
    'headerStatusText',
    'headerConnectBtn',
    'headerDisconnectBtn',
    'setupNoticeBanner',
    'bannerOpenSettingsBtn',
    'cvFileInput',
    'view-dashboard',
    'view-settings',
    'view-about',
    'composeForm',
    'recipientEmail',
    'clearRecipientBtn',
    'recipientError',
    'fixedSubjectPreview',
    'previewModeHtmlBtn',
    'previewModePlainBtn',
    'bodyPreviewFormatted',
    'bodyPreviewPlain',
    'composeAttachmentMeta',
    'composeUploadCvBtn',
    'readyGmail',
    'readyCv',
    'readyRecipient',
    'sendApplicationBtn',
    'sendBtnSpinner',
    'sendBtnIcon',
    'sendBtnLabel',
    'cvCardSubtitle',
    'cvEmptyState',
    'cvDropzone',
    'cvDropzoneSub',
    'restoreDefaultCvBtn',
    'cvLoadedState',
    'cvFilename',
    'cvFileMeta',
    'cvStatusLabel',
    'replaceCvBtn',
    'useDefaultCvLoadedBtn',
    'removeCvBtn',
    'activitySummaryMeta',
    'clearHistoryBtn',
    'activityEmptyState',
    'activityList',
    'googleConfigForm',
    'googleClientIdInput',
    'clientIdError',
    'saveClientIdBtn',
    'resetClientIdBtn',
    'currentOriginValue',
    'copyOriginBtn',
    'settingsGmailStatus',
    'settingsGmailMeta',
    'settingsConnectBtn',
    'settingsDisconnectBtn',
    'settingsCvFilename',
    'settingsCvMeta',
    'settingsUploadCvBtn',
    'settingsRestoreDefaultCvBtn',
    'settingsDeleteCvBtn',
    'maxCvSizeSelect',
    'appVersionValue',
    'oauthScopeValue',
    'confirmSendModal',
    'closeConfirmSendBtn',
    'cancelSendModalBtn',
    'confirmSendBtn',
    'modalSendSpinner',
    'modalSendLabel',
    'confirmRecipient',
    'confirmSubject',
    'confirmAttachment',
    'confirmSenderRow',
    'confirmSender',
    'confirmActionModal',
    'closeConfirmActionBtn',
    'confirmActionTitle',
    'confirmActionMessage',
    'cancelActionBtn',
    'proceedActionBtn',
    'toastContainer',
  ];

  for (const id of ids) {
    dom[id] = document.getElementById(id);
  }
}

/* ==========================================================================
   Safe SVG & Toast Helpers (Zero unsafe HTML injection)
   ========================================================================== */

const SVG_NS = 'http://www.w3.org/2000/svg';

function createIconSvg(type) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  if (type === 'check') {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '9');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M8.5 12.5l2.3 2.3 4.7-5.1');
    svg.append(circle, path);
  } else if (type === 'error') {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '9');
    const l1 = document.createElementNS(SVG_NS, 'line');
    l1.setAttribute('x1', '15');
    l1.setAttribute('y1', '9');
    l1.setAttribute('x2', '9');
    l1.setAttribute('y2', '15');
    const l2 = document.createElementNS(SVG_NS, 'line');
    l2.setAttribute('x1', '9');
    l2.setAttribute('y1', '9');
    l2.setAttribute('x2', '15');
    l2.setAttribute('y2', '15');
    svg.append(circle, l1, l2);
  } else if (type === 'warning') {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z');
    const l1 = document.createElementNS(SVG_NS, 'line');
    l1.setAttribute('x1', '12');
    l1.setAttribute('y1', '9');
    l1.setAttribute('x2', '12');
    l1.setAttribute('y2', '13');
    const l2 = document.createElementNS(SVG_NS, 'line');
    l2.setAttribute('x1', '12');
    l2.setAttribute('y1', '17');
    l2.setAttribute('x2', '12.01');
    l2.setAttribute('y2', '17');
    svg.append(path, l1, l2);
  } else if (type === 'close') {
    const l1 = document.createElementNS(SVG_NS, 'line');
    l1.setAttribute('x1', '18');
    l1.setAttribute('y1', '6');
    l1.setAttribute('x2', '6');
    l1.setAttribute('y2', '18');
    const l2 = document.createElementNS(SVG_NS, 'line');
    l2.setAttribute('x1', '6');
    l2.setAttribute('y1', '6');
    l2.setAttribute('x2', '18');
    l2.setAttribute('y2', '18');
    svg.append(l1, l2);
  } else {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '9');
    const l1 = document.createElementNS(SVG_NS, 'line');
    l1.setAttribute('x1', '12');
    l1.setAttribute('y1', '16');
    l1.setAttribute('x2', '12');
    l1.setAttribute('y2', '12');
    const l2 = document.createElementNS(SVG_NS, 'line');
    l2.setAttribute('x1', '12');
    l2.setAttribute('y1', '8');
    l2.setAttribute('x2', '12.01');
    l2.setAttribute('y2', '8');
    svg.append(circle, l1, l2);
  }

  return svg;
}

/**
 * Show a non-blocking toast notification.
 * @param {{ type?: 'success' | 'error' | 'warning' | 'info', title: string, message?: string, durationMs?: number }} options
 */
function showToast({ type = 'info', title, message = '', durationMs = 5000 }) {
  if (!dom.toastContainer) return;

  const toast = document.createElement('div');
  toast.className = `toast is-${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const content = document.createElement('div');
  content.className = 'toast-content';

  const iconEl = createIconSvg(type === 'success' ? 'check' : type);
  iconEl.classList.add('toast-icon');

  const textWrap = document.createElement('div');
  const titleEl = document.createElement('div');
  titleEl.className = 'toast-title';
  titleEl.textContent = title;
  textWrap.appendChild(titleEl);

  if (message) {
    const msgEl = document.createElement('div');
    msgEl.className = 'toast-message';
    msgEl.textContent = message;
    textWrap.appendChild(msgEl);
  }

  content.append(iconEl, textWrap);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.appendChild(createIconSvg('close'));

  const dismiss = () => {
    if (toast.parentNode) {
      toast.parentNode.removeChild(toast);
    }
  };
  closeBtn.addEventListener('click', dismiss);

  toast.append(content, closeBtn);
  dom.toastContainer.appendChild(toast);

  if (durationMs > 0) {
    window.setTimeout(dismiss, durationMs);
  }
}

/* ==========================================================================
   Static Template & Info Rendering
   ========================================================================== */

function renderLockedTemplatePreview() {
  if (dom.fixedSubjectPreview) {
    dom.fixedSubjectPreview.textContent = EMAIL_TEMPLATE.subject;
  }

  if (dom.bodyPreviewFormatted) {
    dom.bodyPreviewFormatted.textContent = '';

    for (const paragraphText of EMAIL_TEMPLATE.paragraphs) {
      const p = document.createElement('p');
      p.textContent = paragraphText;
      dom.bodyPreviewFormatted.appendChild(p);
    }

    const sig = document.createElement('div');
    sig.className = 'email-preview-signature';

    const nameRow = document.createElement('div');
    const nameStrong = document.createElement('strong');
    nameStrong.textContent = EMAIL_TEMPLATE.signature.name;
    nameRow.appendChild(nameStrong);

    const roleRow = document.createElement('div');
    roleRow.textContent = EMAIL_TEMPLATE.signature.role;

    const emailRow = document.createElement('div');
    emailRow.textContent = `Email: ${EMAIL_TEMPLATE.signature.email}`;

    const phoneRow = document.createElement('div');
    phoneRow.textContent = `Phone: ${EMAIL_TEMPLATE.signature.phone}`;

    sig.append(nameRow, roleRow, emailRow, phoneRow);
    dom.bodyPreviewFormatted.appendChild(sig);
  }

  if (dom.bodyPreviewPlain) {
    dom.bodyPreviewPlain.textContent = EMAIL_TEMPLATE.plainText.replace(/\r\n/g, '\n');
  }

  if (dom.appVersionValue) {
    dom.appVersionValue.textContent = APP_CONFIG.version;
  }
  if (dom.oauthScopeValue) {
    dom.oauthScopeValue.textContent = APP_CONFIG.oauthScope;
  }
  if (dom.currentOriginValue) {
    dom.currentOriginValue.textContent = window.location.origin;
  }
}

/* ==========================================================================
   Navigation & Mobile Drawer
   ========================================================================== */

function setActiveView(viewName) {
  const validView = PAGE_TITLES[viewName] ? viewName : 'dashboard';
  appState.activeView = validView;

  if (dom.pageTitle) {
    dom.pageTitle.textContent = PAGE_TITLES[validView];
  }

  const views = ['dashboard', 'settings', 'about'];
  for (const name of views) {
    const section = dom[`view-${name}`];
    if (section) {
      section.hidden = name !== validView;
      section.classList.toggle('is-active', name === validView);
    }
  }

  document.querySelectorAll('.nav-item[data-nav]').forEach((btn) => {
    const isCurrent = btn.getAttribute('data-nav') === validView;
    btn.classList.toggle('is-active', isCurrent);
    if (isCurrent) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  closeMobileSidebar();
}

function openMobileSidebar() {
  if (!dom.sidebar || !dom.sidebarBackdrop) return;
  dom.sidebar.classList.add('is-open');
  dom.sidebarBackdrop.hidden = false;
  dom.openSidebarBtn?.setAttribute('aria-expanded', 'true');
}

function closeMobileSidebar() {
  if (!dom.sidebar || !dom.sidebarBackdrop) return;
  dom.sidebar.classList.remove('is-open');
  dom.sidebarBackdrop.hidden = true;
  dom.openSidebarBtn?.setAttribute('aria-expanded', 'false');
}

/* ==========================================================================
   UI State Renderers
   ========================================================================== */

function renderConnectionUi() {
  const state = getConnectionState();
  const hasClientId = Boolean(getGoogleClientId());

  if (dom.setupNoticeBanner) {
    dom.setupNoticeBanner.hidden = hasClientId;
  }

  // Header status indicator & action buttons
  if (dom.headerStatusIcon && dom.headerStatusText) {
    dom.headerStatusIcon.textContent = '';
    dom.headerStatusIcon.classList.remove('is-connected', 'is-disconnected', 'is-expired');

    if (state.connected) {
      dom.headerStatusIcon.classList.add('is-connected');
      dom.headerStatusIcon.appendChild(createIconSvg('check'));
      dom.headerStatusText.textContent = state.email
        ? `Connected · ${state.email}`
        : 'Gmail connected';
    } else if (state.expired) {
      dom.headerStatusIcon.classList.add('is-expired');
      dom.headerStatusIcon.appendChild(createIconSvg('warning'));
      dom.headerStatusText.textContent = 'Gmail session expired';
    } else {
      dom.headerStatusIcon.classList.add('is-disconnected');
      dom.headerStatusIcon.appendChild(createIconSvg('info'));
      dom.headerStatusText.textContent = 'Gmail not connected';
    }
  }

  if (dom.headerConnectBtn && dom.headerDisconnectBtn) {
    dom.headerConnectBtn.hidden = state.connected;
    dom.headerConnectBtn.disabled = appState.isConnecting;
    const labelSpan = dom.headerConnectBtn.querySelector('.gsi-btn-label');
    if (labelSpan) {
      labelSpan.textContent = appState.isConnecting
        ? 'Connecting...'
        : state.expired
          ? 'Reconnect Gmail'
          : 'Connect Gmail';
    }
    dom.headerDisconnectBtn.hidden = !state.connected;
  }

  // Sidebar footer account status
  if (dom.sidebarAccountStatus && dom.sidebarTokenExpiry && dom.sidebarAuthBtn) {
    if (state.connected) {
      dom.sidebarAccountStatus.textContent = state.email || 'Authorized (send-only)';
      dom.sidebarTokenExpiry.hidden = false;
      dom.sidebarTokenExpiry.textContent = formatRemainingDuration(state.remainingMs);
      dom.sidebarAuthBtn.textContent = 'Disconnect Gmail';
      dom.sidebarAuthBtn.disabled = false;
    } else {
      dom.sidebarAccountStatus.textContent = state.expired ? 'Session expired' : 'Not connected';
      dom.sidebarTokenExpiry.hidden = true;
      dom.sidebarTokenExpiry.textContent = '';
      dom.sidebarAuthBtn.textContent = appState.isConnecting ? 'Connecting...' : 'Connect Gmail';
      dom.sidebarAuthBtn.disabled = appState.isConnecting;
    }
  }

  // Settings Gmail status
  if (dom.settingsGmailStatus && dom.settingsGmailMeta && dom.settingsConnectBtn && dom.settingsDisconnectBtn) {
    if (state.connected) {
      dom.settingsGmailStatus.textContent = state.email
        ? `Connected as ${state.email}`
        : 'Connected to Gmail (send-only permission)';
      dom.settingsGmailMeta.textContent = `Active in-memory session · ${formatRemainingDuration(state.remainingMs)}`;
      dom.settingsConnectBtn.hidden = true;
      dom.settingsDisconnectBtn.hidden = false;
    } else {
      dom.settingsGmailStatus.textContent = state.expired ? 'Session expired' : 'Not connected';
      dom.settingsGmailMeta.textContent = hasClientId
        ? 'Click Connect Gmail to authorize sending via Google OAuth.'
        : 'Save a Google OAuth Web Client ID above to enable Gmail sign-in.';
      dom.settingsConnectBtn.hidden = false;
      dom.settingsConnectBtn.disabled = appState.isConnecting;
      dom.settingsConnectBtn.textContent = appState.isConnecting ? 'Connecting...' : 'Connect Gmail';
      dom.settingsDisconnectBtn.hidden = true;
    }
  }

  renderComposeReadiness();
}

function renderCvUi() {
  const cv = appState.cvRecord;
  const maxSizeMb = appState.maxCvSizeMb;

  if (dom.cvDropzoneSub) {
    dom.cvDropzoneSub.textContent = `Drop your PDF resume here or click to select from your device (up to ${maxSizeMb} MB).`;
  }

  if (dom.maxCvSizeSelect) {
    /** @type {HTMLSelectElement} */ (dom.maxCvSizeSelect).value = String(maxSizeMb);
  }

  if (cv) {
    const isBundledAsset = cv.source === 'asset';
    if (dom.cvCardSubtitle) {
      dom.cvCardSubtitle.textContent = isBundledAsset
        ? 'Default resume loaded from assets/'
        : 'Custom resume stored locally in IndexedDB';
    }
    if (dom.cvEmptyState) dom.cvEmptyState.hidden = true;
    if (dom.cvLoadedState) dom.cvLoadedState.hidden = false;
    if (dom.cvFilename) dom.cvFilename.textContent = cv.filename;
    if (dom.cvFileMeta) {
      dom.cvFileMeta.textContent = isBundledAsset
        ? `${formatFileSize(cv.size)} · Bundled asset (assets/)`
        : `${formatFileSize(cv.size)} · Saved ${formatDateTime(cv.uploadedAt)}`;
    }
    if (dom.cvStatusLabel) {
      dom.cvStatusLabel.textContent = isBundledAsset
        ? 'Verified PDF · Default resume ready'
        : 'Verified PDF · Automatically attached';
    }
    if (dom.useDefaultCvLoadedBtn) {
      dom.useDefaultCvLoadedBtn.hidden = isBundledAsset;
    }

    if (dom.composeAttachmentMeta) {
      dom.composeAttachmentMeta.textContent = `${cv.filename} (${formatFileSize(cv.size)})`;
      dom.composeAttachmentMeta.classList.remove('is-missing');
    }
    if (dom.composeUploadCvBtn) {
      dom.composeUploadCvBtn.textContent = 'Replace CV';
    }

    if (dom.settingsCvFilename) dom.settingsCvFilename.textContent = cv.filename;
    if (dom.settingsCvMeta) {
      dom.settingsCvMeta.textContent = isBundledAsset
        ? `PDF Document · ${formatFileSize(cv.size)} · Bundled in assets/ folder`
        : `PDF Document · ${formatFileSize(cv.size)} · Stored in IndexedDB (${formatDateTime(cv.uploadedAt)})`;
    }
    if (dom.settingsUploadCvBtn) dom.settingsUploadCvBtn.textContent = 'Replace CV';
    if (dom.settingsRestoreDefaultCvBtn) {
      dom.settingsRestoreDefaultCvBtn.hidden = isBundledAsset;
    }
    if (dom.settingsDeleteCvBtn) dom.settingsDeleteCvBtn.hidden = false;
  } else {
    if (dom.cvCardSubtitle) {
      dom.cvCardSubtitle.textContent = 'Upload a PDF or restore your default resume from assets/';
    }
    if (dom.cvEmptyState) dom.cvEmptyState.hidden = false;
    if (dom.cvLoadedState) dom.cvLoadedState.hidden = true;

    if (dom.composeAttachmentMeta) {
      dom.composeAttachmentMeta.textContent = 'No CV attached — upload a PDF or restore default resume';
      dom.composeAttachmentMeta.classList.add('is-missing');
    }
    if (dom.composeUploadCvBtn) {
      dom.composeUploadCvBtn.textContent = 'Upload CV';
    }

    if (dom.settingsCvFilename) dom.settingsCvFilename.textContent = 'No CV attached';
    if (dom.settingsCvMeta) {
      dom.settingsCvMeta.textContent = 'Upload a PDF or restore the bundled resume from assets/.';
    }
    if (dom.settingsUploadCvBtn) dom.settingsUploadCvBtn.textContent = 'Upload CV';
    if (dom.settingsRestoreDefaultCvBtn) dom.settingsRestoreDefaultCvBtn.hidden = false;
    if (dom.settingsDeleteCvBtn) dom.settingsDeleteCvBtn.hidden = true;
  }

  renderComposeReadiness();
}

function renderComposeReadiness() {
  const input = /** @type {HTMLInputElement | null} */ (dom.recipientEmail);
  const rawRecipient = input ? input.value : '';
  const emailCheck = validateEmail(rawRecipient);
  const auth = getConnectionState();
  const hasCv = Boolean(appState.cvRecord);

  if (dom.clearRecipientBtn) {
    dom.clearRecipientBtn.hidden = !rawRecipient.trim();
  }

  if (dom.readyGmail) {
    dom.readyGmail.textContent = auth.connected ? 'Gmail ready' : 'Gmail required';
    dom.readyGmail.classList.toggle('is-ready', auth.connected);
    dom.readyGmail.classList.toggle('is-missing', !auth.connected);
  }

  if (dom.readyCv) {
    dom.readyCv.textContent = hasCv ? 'CV attached' : 'CV required';
    dom.readyCv.classList.toggle('is-ready', hasCv);
    dom.readyCv.classList.toggle('is-missing', !hasCv);
  }

  if (dom.readyRecipient) {
    dom.readyRecipient.textContent = emailCheck.valid ? 'Recipient valid' : 'Recipient required';
    dom.readyRecipient.classList.toggle('is-ready', emailCheck.valid);
    dom.readyRecipient.classList.toggle('is-missing', !emailCheck.valid);
  }

  const canSend = auth.connected && hasCv && emailCheck.valid && !appState.isSending;

  if (dom.sendApplicationBtn) {
    /** @type {HTMLButtonElement} */ (dom.sendApplicationBtn).disabled = !canSend;
  }
  if (dom.sendBtnSpinner) {
    dom.sendBtnSpinner.hidden = !appState.isSending;
  }
  if (dom.sendBtnIcon) {
    dom.sendBtnIcon.hidden = appState.isSending;
  }
  if (dom.sendBtnLabel) {
    dom.sendBtnLabel.textContent = appState.isSending ? 'Sending...' : 'Send Application';
  }
}

function renderActivityList() {
  const allItems = appState.activityHistory;
  const sentCount = allItems.filter((item) => item.status === 'success').length;

  if (dom.activitySummaryMeta) {
    const total = allItems.length;
    dom.activitySummaryMeta.textContent =
      total === 0
        ? '0 applications logged'
        : `${total} attempt${total === 1 ? '' : 's'} · ${sentCount} sent`;
  }

  if (dom.clearHistoryBtn) {
    dom.clearHistoryBtn.hidden = allItems.length === 0;
  }

  const filtered =
    appState.activityFilter === 'all'
      ? allItems
      : allItems.filter((item) => item.status === appState.activityFilter);

  if (!dom.activityList || !dom.activityEmptyState) return;

  if (filtered.length === 0) {
    dom.activityList.hidden = true;
    dom.activityEmptyState.hidden = false;
    const titleEl = dom.activityEmptyState.querySelector('.empty-state-title');
    const descEl = dom.activityEmptyState.querySelector('.empty-state-desc');
    if (titleEl && descEl) {
      if (allItems.length === 0) {
        titleEl.textContent = 'No sending attempts yet';
        descEl.textContent = 'Confirmed Gmail deliveries and any failed attempts will be logged here locally.';
      } else {
        titleEl.textContent = 'No matching entries';
        descEl.textContent = `No ${appState.activityFilter === 'success' ? 'sent' : 'failed'} attempts recorded yet.`;
      }
    }
    return;
  }

  dom.activityEmptyState.hidden = true;
  dom.activityList.hidden = false;
  dom.activityList.textContent = '';

  for (const item of filtered) {
    const li = document.createElement('li');
    li.className = 'activity-item';

    const topRow = document.createElement('div');
    topRow.className = 'activity-row-top';

    const recipientEl = document.createElement('span');
    recipientEl.className = 'activity-recipient';
    recipientEl.textContent = item.recipient;
    recipientEl.title = item.recipient;

    const statusEl = document.createElement('span');
    statusEl.className = `activity-status ${item.status === 'success' ? 'is-success' : 'is-failed'}`;
    statusEl.appendChild(createIconSvg(item.status === 'success' ? 'check' : 'error'));
    const statusLabel = document.createElement('span');
    statusLabel.textContent = item.status === 'success' ? 'Sent' : 'Failed';
    statusEl.appendChild(statusLabel);

    topRow.append(recipientEl, statusEl);

    const metaEl = document.createElement('div');
    metaEl.className = 'activity-meta';
    const metaParts = [formatDateTime(item.timestamp)];
    if (item.attachmentFilename) {
      metaParts.push(item.attachmentFilename);
    }
    metaEl.textContent = metaParts.join(' · ');

    li.append(topRow, metaEl);

    if (item.status === 'failed' && item.errorMessage) {
      const errEl = document.createElement('div');
      errEl.className = 'activity-error-detail';
      errEl.textContent = item.errorMessage;
      li.appendChild(errEl);
    }

    dom.activityList.appendChild(li);
  }
}

/* ==========================================================================
   CV File Handling
   ========================================================================== */

function triggerCvFilePicker() {
  const fileInput = /** @type {HTMLInputElement | null} */ (dom.cvFileInput);
  if (!fileInput) return;
  fileInput.value = '';
  fileInput.click();
}

async function handleCvFileSelected(file) {
  if (!file) return;

  const check = await validatePdfFile(file, appState.maxCvSizeMb);
  if (!check.valid) {
    showToast({
      type: 'error',
      title: 'Invalid CV file',
      message: check.error,
    });
    return;
  }

  try {
    const savedRecord = await saveCvToIndexedDb(file);
    setDefaultCvDismissed(false);
    appState.cvRecord = { ...savedRecord, source: 'indexeddb' };
    renderCvUi();
    showToast({
      type: 'success',
      title: 'CV saved locally',
      message: `${savedRecord.filename} (${formatFileSize(savedRecord.size)}) is ready to attach.`,
    });
  } catch (err) {
    showToast({
      type: 'error',
      title: 'Could not save CV',
      message: err instanceof Error ? err.message : 'IndexedDB storage error.',
    });
  }
}

async function handleRestoreDefaultCv() {
  try {
    await deleteCvFromIndexedDb().catch(() => {});
    setDefaultCvDismissed(false);
    const assetCv = await loadDefaultCvFromAssets();
    if (!assetCv) {
      showToast({
        type: 'error',
        title: 'Default resume unavailable',
        message: `Could not load ${APP_CONFIG.defaultCvAsset.filename} from assets/.`,
      });
      return;
    }
    appState.cvRecord = assetCv;
    renderCvUi();
    showToast({
      type: 'success',
      title: 'Default resume loaded',
      message: `${assetCv.filename} (${formatFileSize(assetCv.size)}) is ready to attach.`,
    });
  } catch (err) {
    showToast({
      type: 'error',
      title: 'Could not load default resume',
      message: err instanceof Error ? err.message : 'Unexpected error loading asset PDF.',
    });
  }
}

function requestRemoveCv() {
  if (!appState.cvRecord) return;
  const isBundledAsset = appState.cvRecord.source === 'asset';
  openActionConfirmModal({
    title: isBundledAsset ? 'Detach default CV?' : 'Remove stored CV?',
    message: isBundledAsset
      ? `This will detach "${appState.cvRecord.filename}" so no resume is attached until you upload another PDF or restore the default asset resume.`
      : `This will permanently delete "${appState.cvRecord.filename}" from IndexedDB in this browser profile. You can upload another PDF or restore the default resume at any time.`,
    confirmLabel: 'Remove CV',
    onConfirm: async () => {
      try {
        if (isBundledAsset) {
          setDefaultCvDismissed(true);
        } else {
          await deleteCvFromIndexedDb();
          setDefaultCvDismissed(true);
        }
        appState.cvRecord = null;
        renderCvUi();
        showToast({
          type: 'info',
          title: 'CV removed',
          message: isBundledAsset
            ? 'Default resume detached. You can restore it or upload another PDF anytime.'
            : 'Your custom CV has been deleted from browser IndexedDB storage.',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Failed to remove CV',
          message: err instanceof Error ? err.message : 'IndexedDB error.',
        });
      }
    },
  });
}

/* ==========================================================================
   Gmail Auth Actions
   ========================================================================== */

async function handleConnectGmail() {
  if (appState.isConnecting) return;

  if (!getGoogleClientId()) {
    setActiveView('settings');
    dom.googleClientIdInput?.focus();
    showToast({
      type: 'warning',
      title: 'Google Client ID needed',
      message: 'Enter and save your Google OAuth Web Client ID in Settings first.',
    });
    return;
  }

  appState.isConnecting = true;
  renderConnectionUi();

  try {
    const result = await connectGmail();
    showToast({
      type: 'success',
      title: 'Gmail connected',
      message: result.email
        ? `Authorized sending for ${result.email}.`
        : 'Gmail send permission granted for this session.',
    });
  } catch (err) {
    showToast({
      type: 'error',
      title: 'Gmail connection failed',
      message: err instanceof Error ? err.message : 'Unable to authenticate with Google.',
      durationMs: 7000,
    });
  } finally {
    appState.isConnecting = false;
    renderConnectionUi();
  }
}

async function handleDisconnectGmail() {
  await disconnectGmail();
  showToast({
    type: 'info',
    title: 'Gmail disconnected',
    message: 'Your in-memory OAuth access token has been cleared.',
  });
}

/* ==========================================================================
   Confirmation Modals & Sending Workflow
   ========================================================================== */

function openSendConfirmModal(recipientEmail) {
  if (!dom.confirmSendModal || !appState.cvRecord) return;

  const auth = getConnectionState();
  if (dom.confirmRecipient) dom.confirmRecipient.textContent = recipientEmail;
  if (dom.confirmSubject) dom.confirmSubject.textContent = EMAIL_TEMPLATE.subject;
  if (dom.confirmAttachment) {
    dom.confirmAttachment.textContent = `${appState.cvRecord.filename} (${formatFileSize(appState.cvRecord.size)})`;
  }

  if (dom.confirmSenderRow && dom.confirmSender) {
    if (auth.email) {
      dom.confirmSenderRow.hidden = false;
      dom.confirmSender.textContent = auth.email;
    } else {
      dom.confirmSenderRow.hidden = true;
      dom.confirmSender.textContent = '';
    }
  }

  dom.confirmSendModal.hidden = false;
  dom.confirmSendBtn?.focus();
}

function closeSendConfirmModal() {
  if (appState.isSending) return;
  if (dom.confirmSendModal) {
    dom.confirmSendModal.hidden = true;
  }
}

function setModalSendingState(sending) {
  if (dom.confirmSendBtn) {
    /** @type {HTMLButtonElement} */ (dom.confirmSendBtn).disabled = sending;
  }
  if (dom.cancelSendModalBtn) {
    /** @type {HTMLButtonElement} */ (dom.cancelSendModalBtn).disabled = sending;
  }
  if (dom.closeConfirmSendBtn) {
    /** @type {HTMLButtonElement} */ (dom.closeConfirmSendBtn).disabled = sending;
  }
  if (dom.modalSendSpinner) {
    dom.modalSendSpinner.hidden = !sending;
  }
  if (dom.modalSendLabel) {
    dom.modalSendLabel.textContent = sending ? 'Sending via Gmail...' : 'Confirm & Send';
  }
}

function handleComposeSubmit(event) {
  event.preventDefault();
  if (appState.isSending) return;

  const input = /** @type {HTMLInputElement | null} */ (dom.recipientEmail);
  const emailCheck = validateEmail(input ? input.value : '');

  if (!emailCheck.valid) {
    setRecipientValidationError(emailCheck.error);
    input?.focus();
    return;
  }
  setRecipientValidationError('');

  const auth = getConnectionState();
  if (!auth.connected) {
    showToast({
      type: 'warning',
      title: 'Gmail not connected',
      message: auth.expired
        ? 'Your Gmail token has expired. Reconnect Gmail before sending.'
        : 'Connect your Gmail account before sending an application.',
    });
    return;
  }

  if (!appState.cvRecord) {
    showToast({
      type: 'warning',
      title: 'CV required',
      message: 'Upload your PDF CV so it can be attached automatically.',
    });
    return;
  }

  openSendConfirmModal(emailCheck.email);
}

async function executeConfirmedSend() {
  if (appState.isSending) return;

  const input = /** @type {HTMLInputElement | null} */ (dom.recipientEmail);
  const emailCheck = validateEmail(input ? input.value : '');
  if (!emailCheck.valid) {
    closeSendConfirmModal();
    setRecipientValidationError(emailCheck.error);
    return;
  }

  // Re-read fresh CV binary right before sending to guarantee integrity
  let latestCv = appState.cvRecord;
  try {
    if (latestCv?.source === 'asset') {
      const freshAsset = await loadDefaultCvFromAssets();
      if (freshAsset) {
        latestCv = freshAsset;
        appState.cvRecord = freshAsset;
      }
    } else {
      const storedCv = await loadCvFromIndexedDb();
      if (storedCv) {
        latestCv = { ...storedCv, source: 'indexeddb' };
        appState.cvRecord = latestCv;
      }
    }
  } catch {
    // Fallback to in-memory record if already loaded
  }

  if (!latestCv) {
    closeSendConfirmModal();
    renderCvUi();
    showToast({
      type: 'error',
      title: 'CV not found',
      message: 'Your stored CV could not be read from IndexedDB. Please re-upload your PDF.',
    });
    return;
  }

  appState.isSending = true;
  setModalSendingState(true);
  renderComposeReadiness();

  try {
    const result = await sendApplicationEmail({
      recipientEmail: emailCheck.email,
      cvRecord: latestCv,
    });

    // Only log success after Gmail confirms HTTP 200 + message ID
    appState.activityHistory = appendActivityEntry({
      recipient: emailCheck.email,
      status: 'success',
      attachmentFilename: latestCv.filename,
      gmailMessageId: result.id,
    });
    renderActivityList();

    if (input) {
      input.value = '';
    }
    setRecipientValidationError('');

    appState.isSending = false;
    setModalSendingState(false);
    closeSendConfirmModal();
    renderComposeReadiness();

    showToast({
      type: 'success',
      title: 'Application sent via Gmail',
      message: `Delivered to ${emailCheck.email} with ${latestCv.filename} attached.`,
      durationMs: 6500,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to send application email.';
    appState.activityHistory = appendActivityEntry({
      recipient: emailCheck.email,
      status: 'failed',
      attachmentFilename: latestCv.filename,
      errorMessage: message,
    });
    renderActivityList();

    appState.isSending = false;
    setModalSendingState(false);
    closeSendConfirmModal();
    renderConnectionUi();

    showToast({
      type: 'error',
      title: 'Sending failed',
      message,
      durationMs: 8000,
    });
  }
}

function openActionConfirmModal({ title, message, confirmLabel, onConfirm }) {
  if (!dom.confirmActionModal) return;
  appState.pendingConfirmAction = onConfirm;
  if (dom.confirmActionTitle) dom.confirmActionTitle.textContent = title;
  if (dom.confirmActionMessage) dom.confirmActionMessage.textContent = message;
  if (dom.proceedActionBtn) dom.proceedActionBtn.textContent = confirmLabel || 'Confirm';
  dom.confirmActionModal.hidden = false;
  dom.proceedActionBtn?.focus();
}

function closeActionConfirmModal() {
  appState.pendingConfirmAction = null;
  if (dom.confirmActionModal) {
    dom.confirmActionModal.hidden = true;
  }
}

/* ==========================================================================
   Input Validation Helpers & Settings Handlers
   ========================================================================== */

function setRecipientValidationError(message) {
  const input = /** @type {HTMLInputElement | null} */ (dom.recipientEmail);
  if (!input || !dom.recipientError) return;
  if (message) {
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
    dom.recipientError.textContent = message;
    dom.recipientError.hidden = false;
  } else {
    input.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
    dom.recipientError.textContent = '';
    dom.recipientError.hidden = true;
  }
}

function setClientIdValidationError(message) {
  const input = /** @type {HTMLInputElement | null} */ (dom.googleClientIdInput);
  if (!input || !dom.clientIdError) return;
  if (message) {
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
    dom.clientIdError.textContent = message;
    dom.clientIdError.hidden = false;
  } else {
    input.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
    dom.clientIdError.textContent = '';
    dom.clientIdError.hidden = true;
  }
}

function handleSaveGoogleConfig(event) {
  event.preventDefault();
  const input = /** @type {HTMLInputElement | null} */ (dom.googleClientIdInput);
  const check = validateGoogleClientId(input ? input.value : '');
  if (!check.valid) {
    setClientIdValidationError(check.error);
    input?.focus();
    return;
  }

  setClientIdValidationError('');
  setSavedClientId(check.clientId);
  setGoogleClientId(check.clientId);
  if (input) input.value = check.clientId;

  renderConnectionUi();
  showToast({
    type: 'success',
    title: 'Configuration saved',
    message: 'Google OAuth Client ID has been saved locally. You can now connect Gmail.',
  });
}

function handleClearGoogleConfig() {
  const input = /** @type {HTMLInputElement | null} */ (dom.googleClientIdInput);
  setSavedClientId('');
  setGoogleClientId('');
  if (input) input.value = '';
  setClientIdValidationError('');
  renderConnectionUi();
  showToast({
    type: 'info',
    title: 'Client ID cleared',
    message: 'Saved Google OAuth Client ID was removed from LocalStorage.',
  });
}

async function handleCopyOrigin() {
  const origin = window.location.origin;
  try {
    await navigator.clipboard.writeText(origin);
    showToast({
      type: 'success',
      title: 'Origin copied',
      message: `${origin} copied to clipboard.`,
      durationMs: 3000,
    });
  } catch {
    showToast({
      type: 'info',
      title: 'Copy origin manually',
      message: origin,
    });
  }
}

/* ==========================================================================
   Event Wiring & Initialization
   ========================================================================== */

function bindEvents() {
  // Navigation
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (event) => {
      event.preventDefault();
      const target = el.getAttribute('data-nav');
      if (target) setActiveView(target);
    });
  });

  dom.bannerOpenSettingsBtn?.addEventListener('click', () => {
    setActiveView('settings');
    dom.googleClientIdInput?.focus();
  });

  // Mobile sidebar controls
  dom.openSidebarBtn?.addEventListener('click', openMobileSidebar);
  dom.closeSidebarBtn?.addEventListener('click', closeMobileSidebar);
  dom.sidebarBackdrop?.addEventListener('click', closeMobileSidebar);

  // Auth buttons
  dom.headerConnectBtn?.addEventListener('click', handleConnectGmail);
  dom.headerDisconnectBtn?.addEventListener('click', handleDisconnectGmail);
  dom.settingsConnectBtn?.addEventListener('click', handleConnectGmail);
  dom.settingsDisconnectBtn?.addEventListener('click', handleDisconnectGmail);
  dom.sidebarAuthBtn?.addEventListener('click', () => {
    if (getConnectionState().connected) {
      handleDisconnectGmail();
    } else {
      handleConnectGmail();
    }
  });

  // Compose form & recipient validation
  dom.composeForm?.addEventListener('submit', handleComposeSubmit);
  dom.recipientEmail?.addEventListener('input', () => {
    const input = /** @type {HTMLInputElement} */ (dom.recipientEmail);
    const val = input.value.trim();
    if (!val) {
      setRecipientValidationError('');
    } else if (dom.recipientError && !dom.recipientError.hidden) {
      const check = validateEmail(val);
      if (check.valid) setRecipientValidationError('');
    }
    renderComposeReadiness();
  });

  dom.recipientEmail?.addEventListener('blur', () => {
    const input = /** @type {HTMLInputElement} */ (dom.recipientEmail);
    const val = input.value.trim();
    if (val) {
      const check = validateEmail(val);
      setRecipientValidationError(check.valid ? '' : check.error);
    }
  });

  dom.clearRecipientBtn?.addEventListener('click', () => {
    const input = /** @type {HTMLInputElement | null} */ (dom.recipientEmail);
    if (input) {
      input.value = '';
      input.focus();
    }
    setRecipientValidationError('');
    renderComposeReadiness();
  });

  // Email preview format toggle (Formatted vs Plain text)
  dom.previewModeHtmlBtn?.addEventListener('click', () => {
    appState.previewMode = 'html';
    dom.previewModeHtmlBtn?.classList.add('is-active');
    dom.previewModeHtmlBtn?.setAttribute('aria-selected', 'true');
    dom.previewModePlainBtn?.classList.remove('is-active');
    dom.previewModePlainBtn?.setAttribute('aria-selected', 'false');
    if (dom.bodyPreviewFormatted) dom.bodyPreviewFormatted.hidden = false;
    if (dom.bodyPreviewPlain) dom.bodyPreviewPlain.hidden = true;
  });

  dom.previewModePlainBtn?.addEventListener('click', () => {
    appState.previewMode = 'plain';
    dom.previewModePlainBtn?.classList.add('is-active');
    dom.previewModePlainBtn?.setAttribute('aria-selected', 'true');
    dom.previewModeHtmlBtn?.classList.remove('is-active');
    dom.previewModeHtmlBtn?.setAttribute('aria-selected', 'false');
    if (dom.bodyPreviewFormatted) dom.bodyPreviewFormatted.hidden = true;
    if (dom.bodyPreviewPlain) dom.bodyPreviewPlain.hidden = false;
  });

  // CV upload, drag-and-drop, replace, remove
  dom.cvFileInput?.addEventListener('change', (event) => {
    const target = /** @type {HTMLInputElement} */ (event.target);
    const file = target.files?.[0];
    if (file) {
      handleCvFileSelected(file);
    }
  });

  dom.cvDropzone?.addEventListener('click', triggerCvFilePicker);
  dom.cvDropzone?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      triggerCvFilePicker();
    }
  });

  dom.cvDropzone?.addEventListener('dragover', (event) => {
    event.preventDefault();
    dom.cvDropzone?.classList.add('is-dragover');
  });

  dom.cvDropzone?.addEventListener('dragleave', () => {
    dom.cvDropzone?.classList.remove('is-dragover');
  });

  dom.cvDropzone?.addEventListener('drop', (event) => {
    event.preventDefault();
    dom.cvDropzone?.classList.remove('is-dragover');
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      handleCvFileSelected(file);
    }
  });

  dom.composeUploadCvBtn?.addEventListener('click', triggerCvFilePicker);
  dom.replaceCvBtn?.addEventListener('click', triggerCvFilePicker);
  dom.settingsUploadCvBtn?.addEventListener('click', triggerCvFilePicker);
  dom.restoreDefaultCvBtn?.addEventListener('click', handleRestoreDefaultCv);
  dom.useDefaultCvLoadedBtn?.addEventListener('click', handleRestoreDefaultCv);
  dom.settingsRestoreDefaultCvBtn?.addEventListener('click', handleRestoreDefaultCv);
  dom.removeCvBtn?.addEventListener('click', requestRemoveCv);
  dom.settingsDeleteCvBtn?.addEventListener('click', requestRemoveCv);

  // Activity filter & clear
  document.querySelectorAll('[data-activity-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.getAttribute('data-activity-filter') || 'all';
      appState.activityFilter = filter;
      document.querySelectorAll('[data-activity-filter]').forEach((tab) => {
        const active = tab === btn;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });
      renderActivityList();
    });
  });

  dom.clearHistoryBtn?.addEventListener('click', () => {
    openActionConfirmModal({
      title: 'Clear activity history?',
      message: 'This will remove the local sending log from this browser. Already-sent emails remain in your Gmail Sent folder.',
      confirmLabel: 'Clear History',
      onConfirm: () => {
        clearActivityHistory();
        appState.activityHistory = [];
        renderActivityList();
        showToast({
          type: 'info',
          title: 'Activity cleared',
          message: 'Local sending history has been cleared.',
        });
      },
    });
  });

  // Settings form & controls
  dom.googleConfigForm?.addEventListener('submit', handleSaveGoogleConfig);
  dom.resetClientIdBtn?.addEventListener('click', handleClearGoogleConfig);
  dom.copyOriginBtn?.addEventListener('click', handleCopyOrigin);

  dom.maxCvSizeSelect?.addEventListener('change', (event) => {
    const val = Number(/** @type {HTMLSelectElement} */ (event.target).value);
    setMaxCvSizeMb(val);
    appState.maxCvSizeMb = getMaxCvSizeMb();
    renderCvUi();
    showToast({
      type: 'success',
      title: 'Max CV size updated',
      message: `PDF uploads up to ${appState.maxCvSizeMb} MB are now accepted.`,
      durationMs: 3000,
    });
  });

  // Send Confirmation Modal
  dom.closeConfirmSendBtn?.addEventListener('click', closeSendConfirmModal);
  dom.cancelSendModalBtn?.addEventListener('click', closeSendConfirmModal);
  dom.confirmSendBtn?.addEventListener('click', executeConfirmedSend);
  dom.confirmSendModal?.addEventListener('click', (event) => {
    if (event.target === dom.confirmSendModal) {
      closeSendConfirmModal();
    }
  });

  // Destructive Action Confirmation Modal
  dom.closeConfirmActionBtn?.addEventListener('click', closeActionConfirmModal);
  dom.cancelActionBtn?.addEventListener('click', closeActionConfirmModal);
  dom.proceedActionBtn?.addEventListener('click', async () => {
    const fn = appState.pendingConfirmAction;
    closeActionConfirmModal();
    if (typeof fn === 'function') {
      await fn();
    }
  });
  dom.confirmActionModal?.addEventListener('click', (event) => {
    if (event.target === dom.confirmActionModal) {
      closeActionConfirmModal();
    }
  });

  // Global keyboard Escape handler
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (dom.confirmSendModal && !dom.confirmSendModal.hidden) {
      closeSendConfirmModal();
    } else if (dom.confirmActionModal && !dom.confirmActionModal.hidden) {
      closeActionConfirmModal();
    } else if (dom.sidebar?.classList.contains('is-open')) {
      closeMobileSidebar();
    }
  });
}

/**
 * In AI Studio preview environments (*.run.app), optionally detect a provisioned
 * oAuthClientId if the user has not saved a custom Client ID in LocalStorage yet.
 * Skipped on GitHub Pages / other hosts to prevent unnecessary 404 requests.
 * @returns {Promise<string>}
 */
async function resolveInitialClientId() {
  const saved = getSavedClientId();
  if (saved) return saved;

  const host = window.location.hostname || '';
  if (host.endsWith('.run.app')) {
    try {
      const res = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.oAuthClientId === 'string' && data.oAuthClientId.trim()) {
          return data.oAuthClientId.trim();
        }
      }
    } catch {
      // Ignore if not present
    }
  }

  return '';
}

async function initApp() {
  cacheDomElements();
  renderLockedTemplatePreview();
  bindEvents();

  // Restore non-sensitive preferences and activity history
  appState.maxCvSizeMb = getMaxCvSizeMb();
  appState.activityHistory = loadActivityHistory();
  renderActivityList();

  // Restore Google Client ID
  const initialClientId = await resolveInitialClientId();
  if (initialClientId) {
    setGoogleClientId(initialClientId);
    if (dom.googleClientIdInput) {
      /** @type {HTMLInputElement} */ (dom.googleClientIdInput).value = initialClientId;
    }
  }

  // Subscribe to OAuth state changes and monitor token expiry
  onAuthStateChange(() => {
    renderConnectionUi();
  });

  window.setInterval(() => {
    const expiredNow = checkTokenExpiry();
    if (expiredNow) {
      showToast({
        type: 'warning',
        title: 'Gmail session expired',
        message: 'Your Google OAuth access token expired. Click Connect Gmail to sign in again.',
      });
    } else if (getConnectionState().connected) {
      renderConnectionUi();
    }
  }, 15000);

  renderConnectionUi();

  // Restore custom CV from IndexedDB, or fall back to bundled default resume in assets/
  try {
    const savedCv = await loadCvFromIndexedDb();
    if (savedCv) {
      appState.cvRecord = { ...savedCv, source: 'indexeddb' };
    } else if (!isDefaultCvDismissed()) {
      appState.cvRecord = await loadDefaultCvFromAssets();
    } else {
      appState.cvRecord = null;
    }
  } catch {
    appState.cvRecord = !isDefaultCvDismissed() ? await loadDefaultCvFromAssets() : null;
  }
  renderCvUi();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

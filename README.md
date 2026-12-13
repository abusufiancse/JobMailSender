# JobMail — Personal Job Application Email Assistant

JobMail is a lightweight, privacy-first, static web application for sending a predefined Flutter / Mobile Application Developer job application email with your PDF CV automatically attached through the Gmail API.

Built with pure **HTML5**, **CSS3**, and **Vanilla ES6+ JavaScript**—zero frontend frameworks, zero backend servers, and ready for **GitHub Pages**.

---

## Project Structure

```text
jobmail/
├── index.html          # Semantic HTML5 layout, views, and accessible modals
├── css/
│   └── style.css       # Complete minimalist SaaS responsive stylesheet
├── js/
│   ├── config.js       # Frozen app constants & locked email subject/body template
│   ├── storage.js      # IndexedDB PDF CV persistence & LocalStorage settings/history
│   ├── gmail.js        # Google Identity Services (OAuth 2.0) & Gmail API sender
│   ├── app.js          # UI interactions, validation, modals, and workflow controller
│   └── utils.js        # Email/PDF validation, formatting, Base64URL & MIME builder
├── assets/
│   └── icons/          # SVG brand logo and favicon
├── README.md           # Setup, Google OAuth, and GitHub Pages guide
└── .gitignore          # Protects private PDF CVs and local environment files
```

---

## Security & Privacy Architecture

- **Minimal OAuth Scope**: Requests only `https://www.googleapis.com/auth/gmail.send`. JobMail cannot read your inbox, drafts, or contacts.
- **In-Memory Tokens Only**: OAuth access tokens remain strictly in JavaScript memory and are never written to `localStorage` or `sessionStorage`.
- **No Client Secrets**: Static browser apps use a public Google Web Application Client ID—never include a client secret in frontend code.
- **Browser-Local CV Storage (IndexedDB)**: Your uploaded PDF CV is stored exclusively in your browser's `IndexedDB` (`JobMailDB`). It is **never** committed to GitHub, placed in `assets/`, stored in `localStorage`, or uploaded to any third-party server.
  - Note: IndexedDB storage is specific to the browser profile on your current device and does not automatically synchronize across devices or browsers. Clearing browser site data will remove the stored CV.
- **Protected `.gitignore`**: `*.pdf` and `assets/*.pdf` are ignored by Git so personal resumes are never accidentally committed.

---

## Step-by-Step Setup Guide

### 1. Create a Google Cloud Project

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project selector at the top left and choose **New Project**.
3. Enter a project name (for example, `JobMail`) and click **Create**.
4. Select your newly created project from the project selector.

### 2. Enable the Gmail API

1. In the left navigation menu, go to **APIs & Services → Library**.
2. Search for **Gmail API**.
3. Click **Gmail API** and press **Enable**.

### 3. Configure the OAuth Consent Screen

1. Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**).
2. Choose **External** (for personal `@gmail.com` accounts) and click **Create**.
3. Fill in the required fields:
   - **App name**: `JobMail`
   - **User support email**: your Gmail address
   - **Developer contact email**: your Gmail address
4. Click **Save and Continue**.
5. Under **Scopes**, click **Add or Remove Scopes**, add:
   ```text
   https://www.googleapis.com/auth/gmail.send
   ```
   and save.
6. Under **Test users**, click **Add Users** and add your personal Gmail address (required while the app is in Testing mode).
7. Save your changes.

### 4. Create a Web Application OAuth Client ID

1. Go to **APIs & Services → Credentials** (or **Google Auth Platform → Clients**).
2. Click **Create Credentials → OAuth client ID**.
3. Select **Application type: Web application**.
4. Name it (for example, `JobMail Web Client`).

### 5. Configure Authorized JavaScript Origins

In the OAuth client configuration form, add every origin where you will run JobMail under **Authorized JavaScript origins** (note: origins include protocol + host + port, with **no trailing slash** and **no repository path**):

- For local development:
  - `http://localhost:3000`
  - `http://localhost:5500` (or whichever port you use locally)
  - `http://127.0.0.1:5500`
- For GitHub Pages:
  - `https://<your-github-username>.github.io`
  *(Even if your site lives at `https://<username>.github.io/jobmail/`, the Authorized JavaScript Origin is strictly `https://<username>.github.io`.)*

Click **Create** and copy the generated **Client ID** (it ends with `.apps.googleusercontent.com`). You do **not** need the client secret.

### 6. Add the Client ID Inside JobMail Settings

1. Open JobMail in your browser.
2. Navigate to **Settings** in the sidebar.
3. Paste your Web Application Client ID into the **Google OAuth Client ID** field.
4. Click **Save Configuration**.
5. Verify that the **Authorized JavaScript Origin** shown in Settings matches one of the origins registered in Google Cloud Console.

---

## 7. Run Locally

Because Google Identity Services requires an HTTP/HTTPS origin (not `file://`), serve the folder with any static HTTP server:

```bash
# Option A: Python 3
python3 -m http.server 5500

# Option B: Node.js (npx serve)
npx serve -l 5500 .

# Option C: Vite dev server (if dependencies are installed)
npm run dev
```

Then open `http://localhost:5500` (or `http://localhost:3000`) in your browser.

---

## 8. Push the Project to GitHub

1. Create a new repository on GitHub (for example, `jobmail`).
2. Confirm no `.pdf` CV files exist in your project folder (`.gitignore` already blocks `*.pdf`).
3. Initialize Git and push:

```bash
git init
git add index.html css js assets README.md .gitignore
git commit -m "Initial commit: JobMail personal job application assistant"
git branch -M main
git remote add origin https://github.com/<your-github-username>/jobmail.git
git push -u origin main
```

---

## 9. Enable GitHub Pages

1. Open your repository on GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. Wait 1–2 minutes for GitHub Pages to publish your site at:
   ```text
   https://<your-github-username>.github.io/jobmail/
   ```
6. Make sure `https://<your-github-username>.github.io` is listed under **Authorized JavaScript origins** in your Google Cloud OAuth Client settings.

All CSS, JS, and icon paths use relative `./` URLs, so subdirectory hosting works out of the box without any build step.

---

## 10. Using the Deployed Application

1. Open your JobMail URL.
2. Go to **Settings**, save your Google OAuth Client ID (once per browser profile).
3. Click **Connect Gmail** and sign in with your Google account to grant send-only permission.
4. On the **Dashboard**, upload your PDF CV (for example, `Mobile_Application_Developer_Abu_Sufian_Resume.pdf`). It will be validated and saved locally in IndexedDB—you won't need to re-upload it on future visits.
5. Enter the recruiter's email address in **Compose Application**.
6. Click **Send Application**, verify the recipient, subject, and attached filename in the confirmation dialog, and click **Confirm & Send**.
7. Watch the confirmation toast and **Recent Activity** list—JobMail marks an email as **Sent** only after the Gmail API returns a confirmed message ID.

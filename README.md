# SAM GYM Management System – Google Sheets Integration Guide

> **Complete step-by-step setup instructions.**  
> Follow every step in order. The whole setup takes about 10–15 minutes.

---

## Table of Contents
1. [What was changed](#1-what-was-changed)
2. [Create the Google Spreadsheet](#2-create-the-google-spreadsheet)
3. [Create the Apps Script project](#3-create-the-apps-script-project)
4. [Initialize the spreadsheet sheets](#4-initialize-the-spreadsheet-sheets)
5. [Deploy as a Web App](#5-deploy-as-a-web-app)
6. [Configure the API URL in the website](#6-configure-the-api-url-in-the-website)
7. [Authorize Google account permissions](#7-authorize-google-account-permissions)
8. [Migrate existing local data (optional)](#8-migrate-existing-local-data-optional)
9. [Open on another device](#9-open-on-another-device)
10. [Testing checklist](#10-testing-checklist)
11. [Security notes](#11-security-notes)
12. [Troubleshooting](#12-troubleshooting)
13. [Data structure reference](#13-data-structure-reference)

---

## 1. What was changed

| Area | Before | After |
|------|--------|-------|
| Database | `localStorage` (browser only) | Google Sheets via Apps Script API |
| Cross-device | ❌ No (data stuck in one browser) | ✅ Yes (all devices see the same data) |
| Offline fallback | n/a | Local cache; shows "Offline" indicator |
| Data migration | n/a | One-click migration from old localStorage |
| UI | Identical | Identical (no redesign) + sync indicator + loading states |
| Settings | n/a | New "Google Sheets Integration" panel in Settings |

**Files created / modified:**

| File | Description |
|------|-------------|
| `sam gym.html` | Updated frontend — same UI, new API layer |
| `Code.gs` | Google Apps Script backend (paste into Apps Script editor) |
| `README.md` | This file |

---

## 2. Create the Google Spreadsheet

1. Go to [sheets.new](https://sheets.new) — a blank spreadsheet opens.
2. Click the title **"Untitled spreadsheet"** (top-left) and rename it:  
   `SAM GYM DATABASE`
3. At the bottom of the screen, **rename the default tab** (Sheet1) to `Members`.
4. Add three more sheets by clicking the **+** button:
   - `Payments`
   - `Plans`
   - `Settings`
5. Note the **Spreadsheet ID** from the URL:
   ```
   https://docs.google.com/spreadsheets/d/SPREADSHEET_ID_IS_HERE/edit
   ```
   Copy everything between `/d/` and `/edit`.

> **Do NOT share this spreadsheet publicly.** Keep it private (only you have access).

---

## 3. Create the Apps Script project

1. With your spreadsheet open, click **Extensions → Apps Script**.
2. A new Apps Script project opens in a separate tab.
3. Delete all existing code in the editor (the default `function myFunction(){}` block).
4. Open the file `Code.gs` (provided alongside this README).
5. Paste the **entire contents** of `Code.gs` into the Apps Script editor.
6. Find this line near the top:
   ```javascript
   var SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID_HERE';
   ```
7. Replace `YOUR_SPREADSHEET_ID_HERE` with the Spreadsheet ID you copied in Step 2:
   ```javascript
   var SPREADSHEET_ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms';
   ```
8. Click **File → Save** (or press `Ctrl+S`).
9. Give the project a name: **SAM GYM API**

---

## 4. Initialize the spreadsheet sheets

This one-time step creates all column headers.

1. In the Apps Script editor, find the function dropdown (top of editor, usually shows `myFunction` or the first function).
2. Click the dropdown and select **`setupSpreadsheet`**.
3. Click the **▶ Run** button.
4. When prompted, click **Review permissions → Advanced → Go to SAM GYM API (unsafe)** → **Allow**.
5. Wait for execution to complete (check the **Execution log** at the bottom).
6. You should see: `✅ SAM GYM DATABASE sheets initialised successfully!`
7. Switch back to your spreadsheet — all four sheets now have bold green headers.

---

## 5. Deploy as a Web App

1. In the Apps Script editor, click **Deploy → New deployment**.
2. Click the ⚙️ gear icon next to **"Select type"** and choose **Web App**.
3. Fill in the deployment settings:

   | Field | Value |
   |-------|-------|
   | Description | `SAM GYM API v1` |
   | Execute as | **Me** (your Google account) |
   | Who has access | **Anyone** |

   > **Why "Anyone"?**  
   > The website is a plain HTML file (no server). It calls the Apps Script URL directly from the browser. If you set access to "Only myself", the browser can't pass your credentials and all API calls will fail with 401 errors.  
   >
   > **Is this safe?** The URL itself is a long, unguessable token. Nobody can guess it. The spreadsheet itself is still private — only you can open it. The Apps Script only reads/writes to that one private spreadsheet.  
   >
   > If you're uncomfortable with "Anyone", see [Section 11](#11-security-notes) for a more locked-down approach using an API key check.

4. Click **Deploy**.
5. **Copy the Web App URL** — it looks like:
   ```
   https://script.google.com/macros/s/AKfycbxXXXXXXXXXXX/exec
   ```
6. Keep this URL safe. You'll paste it into the website settings.

---

## 6. Configure the API URL in the website

1. Open `sam gym.html` in your browser.
2. Click **Settings** in the sidebar.
3. Find the **Google Sheets Integration** panel at the top.
4. Paste your Web App URL into the **"Google Apps Script Web App URL"** field.
5. Click **Save & Test Connection**.
6. You should see a green ✅ success message: *"Connection successful: SAM GYM API is running"*
7. The sync indicator in the top bar will show **Connected** in green.

> This URL is stored in `localStorage` per device. You must do this step **once on each device** (laptop, desktop, mobile) that you want to use.

---

## 7. Authorize Google account permissions

The Apps Script runs **as you** on Google's servers. The first time it runs:

1. You'll be asked to authorize the script.
2. Follow the OAuth flow: **Review permissions → Your Google Account → Allow**.
3. The script needs these permissions:
   - **See, edit, create, and delete your spreadsheets** — to read/write the SAM GYM DATABASE spreadsheet.

> These permissions are only used to access the specific spreadsheet you configured. The script does not access any other files or data.

After authorization, the web app works automatically without prompting again.

---

## 8. Migrate existing local data (optional)

If you previously used SAM GYM and have data in your browser's `localStorage`:

1. After configuring the API URL, a **blue banner** will appear:  
   *"Local Data Detected — Would you like to migrate it to Google Sheets?"*
2. Click **Migrate to Google Sheets**.
3. The app will upload only records that don't already exist in Google Sheets (no duplicates).
4. A success toast shows how many members, payments, and plans were migrated.
5. The banner disappears and won't show again.

> If you dismiss the banner, you can still access old data via your browser's localStorage, but it won't sync to Google Sheets automatically.

---

## 9. Open on another device

To access the same data from your phone, tablet, or another computer:

1. Copy the `sam gym.html` file to that device (USB drive, email it to yourself, or host it on a web server).
2. Open `sam gym.html` in a browser on that device.
3. Go to **Settings → Google Sheets Integration** and paste the same Web App URL.
4. Click **Save & Test Connection**.
5. Click **Sync Now** or navigate between pages — all data loads from Google Sheets.

> **Hosting tip:** For the easiest cross-device access, host `sam gym.html` on a free static hosting service like [GitHub Pages](https://pages.github.com) or [Netlify](https://netlify.com). Then you just open the URL on any device — no file copying needed.

---

## 10. Testing checklist

Perform these tests after setup to verify everything works:

### ✅ Add a new member
- Click **Members → Add New Member**
- Fill in name, phone, plan, dates, payment details
- Click **Save Member**
- **Expected:** Toast "Member added successfully" + member appears in table
- **Verify in Google Sheets:** Open the spreadsheet → Members sheet → new row appears

### ✅ Refresh and verify
- Press `F5` to reload the page
- **Expected:** The member you just added still appears (loaded from Google Sheets)

### ✅ Edit the member
- Click the ✏️ edit icon next to the member
- Change a field (e.g., notes) and save
- **Verify in Google Sheets:** The row is updated

### ✅ Record a payment
- Click **Payments → Add New Payment**
- Select the member, enter amount, date, method
- Click **Save Payment**
- **Verify:** Payment appears in Payments table AND the member's paid amount updates
- **Verify in Google Sheets:** New row in Payments sheet

### ✅ Edit/delete a payment
- Click ✏️ to edit a payment → change amount → save
- Note: Editing a payment does NOT double-count the amount
- Delete a payment: click 🗑️ → confirm

### ✅ Add and edit a membership plan
- Click **Membership Plans → Add New Plan**
- Save → verify in Plans sheet
- Edit it → verify update in sheet

### ✅ Update gym settings
- Go to **Settings → Gym Information**
- Change gym name → click **Save Settings**
- Reload page → settings persist from Google Sheets

### ✅ Cross-device test
- Open the website on a second browser or device (after configuring API URL)
- Click **Sync Now** or navigate to Members
- **Expected:** Same members, payments, plans, settings load

### ✅ API unavailable test
- Temporarily enter a wrong API URL in Settings
- Try to add a member
- **Expected:** Error toast "Could not reach Google Sheets" — no silent failure

---

## 11. Security notes

### What is protected
- ✅ The Google Spreadsheet is **private** — only your Google account can open it
- ✅ The Apps Script runs **as you** — it can only access your authorized spreadsheet
- ✅ No passwords, credentials, or API keys are embedded in `sam gym.html`
- ✅ The Web App URL is a long cryptographic token — practically unguessable

### What is not implemented (and why)
- ❌ **Login/password for the website** — not implemented because the user is a single person (the gym owner). Adding login would add complexity without meaningful security benefit for a local/personal tool.
- ❌ **Row-level auth in Apps Script** — the script does not verify who is calling it (beyond the secret URL). Anyone who obtains the Web App URL can read/write data.

### Recommendations
1. **Keep the Web App URL private** — don't share it with anyone.
2. **Don't embed the URL in public code repositories** (e.g., GitHub public repo).
3. **To revoke access** (e.g., if URL is compromised): Go to Apps Script → Deploy → Manage deployments → Archive the deployment → Create a new one with a new URL → Update the URL in Settings.

### Optional: Add an API key check
If you want extra protection, add this to `Code.gs` at the top of `handleRequest()`:

```javascript
var SECRET_KEY = 'your-secret-key-here-change-this';
if (params.key !== SECRET_KEY && (!body || body.key !== SECRET_KEY)) {
  return jsonResponse({ success: false, error: 'Unauthorized' });
}
```

Then append `?key=your-secret-key-here-change-this` to the API URL in Settings. This adds a basic check but is not cryptographically secure — it just raises the bar.

---

## 12. Troubleshooting

### "Unable to connect to Google Sheets"
- Check your internet connection
- Verify the Web App URL is correct (Settings → Google Sheets Integration)
- Make sure the deployment is **Active** (Apps Script → Deploy → Manage deployments)
- Re-deploy if needed (sometimes deployments expire)

### "API error: Unknown action"
- The Apps Script code is outdated — re-paste `Code.gs` and **redeploy** (create a new deployment, not edit existing)

### Data not appearing after adding
- Check the Google Sheet directly — if the row is there, it's a render bug (try refreshing)
- If the row is NOT in the sheet, the API call failed — check browser DevTools → Console for errors

### CORS errors in browser console
- Make sure the deployment "Who has access" is set to **Anyone** (not "Only myself")
- If you recently changed the access, **create a new deployment** (edits to existing deployments don't always take effect immediately)

### "Execution log" shows error in Apps Script
- Check that `SPREADSHEET_ID` is correct
- Make sure you ran `setupSpreadsheet()` first to create headers
- Check that the spreadsheet hasn't been deleted or moved

### Settings not saving to Google Sheets
- Settings are always saved to local cache immediately
- If Google Sheets save fails, a warning toast appears — this means the API is unreachable
- Verify connection with the **Test Connection** button

---

## 13. Data structure reference

### Members sheet columns
| Column | Description |
|--------|-------------|
| id | Unique member ID (e.g., SGM0001) |
| name | Full name |
| phone | Phone number (digits only) |
| email | Email address |
| gender | Male / Female / Other |
| joinDate | Joining date (YYYY-MM-DD) |
| plan | Plan ID |
| planName | Plan display name |
| startDate | Membership start date |
| duration | Duration in months |
| expiry | Membership expiry date |
| total | Total membership amount (₹) |
| paid | Amount paid (₹) |
| payStatus | paid / partial / pending |
| notes | Additional notes |
| createdAt | Record creation date |

### Payments sheet columns
| Column | Description |
|--------|-------------|
| id | Transaction ID (e.g., TRX0001) |
| memberId | Member ID (foreign key) |
| memberName | Member's display name |
| amount | Payment amount (₹) |
| date | Payment date (YYYY-MM-DD) |
| method | Cash / UPI / Bank Transfer / Other |
| status | paid / pending / partial |
| notes | Notes |

### Plans sheet columns
| Column | Description |
|--------|-------------|
| id | Plan ID (e.g., plan1) |
| name | Plan name |
| duration | Duration in months |
| price | Price in ₹ |
| active | true / false |

### Settings sheet columns
| Column | Description |
|--------|-------------|
| key | Setting key |
| value | Setting value |

---

*SAM GYM Management System — Google Sheets Edition*  
*Built with vanilla HTML/CSS/JS + Google Apps Script*

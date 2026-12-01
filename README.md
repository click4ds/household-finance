# Family Finance Manager

An offline-first, browser-persistent personal and family financial management application built for Indian household finances (INR ₹), starting fresh from **January 2027**.

## Key Features

- **Three Independent Family Profiles + Combined Overview**
  - **Kanwaljit Kaur (`KK`)**, **Dharminder Singh (`DS`)**, and **Nirmal Singh (`NS`)**
  - Switch instantly between Combined Family view and individual member dashboards from the sidebar profile switcher.
- **Preloaded Credit Card Register (17 Initial Cards + Unlimited Additions)**
  - Preloaded with Nirmal Singh (`HDFC 1828`, `IDFC 8652`, `IDFC 7782`), Dharminder Singh (`IDFC 2945`, `HDFC NEU 2891`, `FEDERAL 0607`, `AXIS 8333`, `AXIS ACE`), and 9 unassigned cards ready for manual ownership assignment.
  - Color-coded vertical register, credit limit & outstanding tracking, default funding bank linking, and statement history.
- **Local PDF Statement & Key Fact Statement (KFS) Intelligence**
  - Runs 100% locally in the browser using **PDF.js** with **Tesseract.js OCR fallback** for scanned PDFs.
  - Extracts credit card statement amounts, due dates, minimum due reference, and reward points with mandatory manual verification before saving.
  - Extracts RBI Personal Loan KFS fields, separates Principal Repayment from Interest, Processing Fees, GST/Taxes, and Insurance, and computes exact **XIRR Effective APR** alongside the KFS disclosed APR.
- **Monthly Payment Engine & Verified `Paid All`**
  - Generates deterministic EMI schedules and credit card monthly obligations without duplicates.
  - Defaults credit card payment obligations to the **Full Statement Amount** (never Minimum Amount Due), with manual custom amount support.
  - **Paid All** requires manual review and blocks accidental month closure if unpaid obligations remain unless explicitly overridden with an explanation.
- **Immutable Transaction Ledger, Bank Accounts, Reward Points & Reports**
  - Centralized transaction history with search, filters, sorting, and detail inspection.
  - Bank Accounts module stores only last 4 digits and user-maintained balances.
  - Monthly, Annual, and Individual Member reports powered by **Chart.js** strictly from saved IndexedDB records.
- **Local Persistence & JSON Backup / Restore**
  - All records and uploaded PDFs are stored locally in browser **IndexedDB** (`FamilyFinanceManagerDB`).
  - Export and restore complete JSON backups (optionally including PDF attachments) from **Settings**.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## Verification Tests

Navigate to **Settings → Financial Engine Verification Tests** and click **Run Verification Suite** to execute automated checks covering reducing-balance EMI math, principal/interest/fee separation, XIRR effective APR convergence, missing-field APR guards, deterministic EMI IDs, and Paid All verification locks.

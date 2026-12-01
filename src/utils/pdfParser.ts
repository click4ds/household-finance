import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';
import {
  ExtractedCardStatement,
  ExtractedKfsLoan,
} from '../types/finance';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfReadResult {
  text: string;
  method: 'pdfjs' | 'ocr';
  pageCount: number;
  base64Data: string;
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function readPdfLocally(
  file: File,
  onProgress?: (status: string) => void
): Promise<PdfReadResult> {
  onProgress?.('Reading PDF structure locally with PDF.js...');
  const arrayBuffer = await file.arrayBuffer();
  const base64Data = await fileToBase64(file);

  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  const pageTexts: string[] = [];

  for (let p = 1; p <= pageCount; p++) {
    onProgress?.(`Extracting text from page ${p} of ${pageCount}...`);
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Group items by approximate Y coordinate to preserve table & row structure
    const linesMap = new Map<number, Array<{ x: number; str: string }>>();
    for (const item of content.items) {
      if ('str' in item && item.str.trim().length > 0) {
        const y = Math.round(item.transform[5] / 3) * 3;
        const x = item.transform[4];
        const bucket = linesMap.get(y) ?? [];
        bucket.push({ x, str: item.str });
        linesMap.set(y, bucket);
      }
    }

    const sortedYs = Array.from(linesMap.keys()).sort((a, b) => b - a);
    const lines = sortedYs.map((y) => {
      const row = linesMap.get(y)!.sort((a, b) => a.x - b.x);
      return row.map((r) => r.str).join(' ').replace(/\s+/g, ' ').trim();
    });
    pageTexts.push(lines.join('\n'));
  }

  let combinedText = pageTexts.join('\n\n').trim();
  let method: 'pdfjs' | 'ocr' = 'pdfjs';

  // Scanned PDF fallback via Tesseract.js OCR
  if (combinedText.replace(/\s+/g, '').length < 40) {
    method = 'ocr';
    onProgress?.('Minimal embedded text detected. Running local OCR fallback...');
    const ocrPages: string[] = [];
    const worker = await createWorker('eng');
    try {
      const pagesToScan = Math.min(pageCount, 5);
      for (let p = 1; p <= pagesToScan; p++) {
        onProgress?.(`Running local OCR on page ${p} of ${pagesToScan}...`);
        const page = await pdf.getPage(p);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          const {
            data: { text },
          } = await worker.recognize(canvas);
          ocrPages.push(text);
        }
      }
      combinedText = ocrPages.join('\n\n').trim();
    } finally {
      await worker.terminate();
    }
  }

  return {
    text: combinedText,
    method,
    pageCount,
    base64Data,
  };
}

function parseIndianNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹,\s]/g, '').replace(/(INR|Rs\.?)/gi, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

function parseDateStringToIso(raw: string | undefined): string {
  if (!raw) return '';
  const s = raw.trim();

  // YYYY-MM-DD
  const isoMatch = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  // DD MMM YYYY or DD-MMM-YYYY
  const textMatch = s.match(/(\d{1,2})[\s,-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})/);
  if (textMatch) {
    const m = MONTH_MAP[textMatch[2].toLowerCase()];
    if (m) {
      const year =
        textMatch[3].length === 2 ? `20${textMatch[3]}` : textMatch[3];
      return `${year}-${m}-${textMatch[1].padStart(2, '0')}`;
    }
  }

  return '';
}

function matchAmountAfterKeywords(text: string, patterns: RegExp[]): number | null {
  for (const regex of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const val = parseIndianNumber(m[1]);
      if (val !== null) return val;
    }
  }
  return null;
}

function matchStringAfterKeywords(text: string, patterns: RegExp[]): string {
  for (const regex of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      return m[1].trim();
    }
  }
  return '';
}

function detectBankName(text: string): string {
  const upper = text.toUpperCase();
  if (upper.includes('HDFC')) return 'HDFC Bank';
  if (upper.includes('IDFC')) return 'IDFC FIRST Bank';
  if (upper.includes('FEDERAL')) return 'Federal Bank';
  if (upper.includes('AXIS')) return 'Axis Bank';
  if (upper.includes('SBI') || upper.includes('STATE BANK')) return 'SBI Card';
  if (upper.includes('KOTAK')) return 'Kotak Mahindra Bank';
  if (upper.includes('ICICI')) return 'ICICI Bank';
  if (upper.includes('BARODA') || /\bBOB\b/.test(upper)) return 'Bank of Baroda';
  if (upper.includes('YES BANK')) return 'Yes Bank';
  if (upper.includes('PNB') || upper.includes('PUNJAB NATIONAL')) return 'Punjab National Bank';
  if (upper.includes('ONECARD') || upper.includes('FPL')) return 'OneCard';
  if (upper.includes('CSB')) return 'CSB Bank';
  return '';
}

export function extractCardStatementFields(
  text: string,
  method: 'pdfjs' | 'ocr'
): ExtractedCardStatement {
  const confidenceNotes: string[] = [];

  const bankName = detectBankName(text);
  const lastFourMatch =
    text.match(/(?:XXXX|X{4}|\*{4}|ending\s*(?:in|with)?)\s*[-:]?\s*(\d{4})\b/i) ||
    text.match(/Card\s*(?:No|Number)[.:\s]*[X*\d\s-]*(\d{4})\b/i);
  const lastFour = lastFourMatch ? lastFourMatch[1] : '';

  const cardholderName = matchStringAfterKeywords(text, [
    /(?:Name|Card\s*Holder|Cardholder\s*Name|Customer\s*Name)\s*[:\-]\s*([A-Za-z][A-Za-z\s.]{2,40})/i,
  ]);

  const statementDateRaw = matchStringAfterKeywords(text, [
    /Statement\s*(?:Generation\s*)?Date\s*[:\-]?\s*([0-9]{1,2}[\s/-][A-Za-z0-9]{2,9}[\s/-][0-9]{2,4})/i,
  ]);
  const statementDate = parseDateStringToIso(statementDateRaw);

  const dueDateRaw = matchStringAfterKeywords(text, [
    /(?:Payment\s*Due\s*Date|Due\s*Date|Pay\s*By)\s*[:\-]?\s*([0-9]{1,2}[\s/-][A-Za-z0-9]{2,9}[\s/-][0-9]{2,4})/i,
  ]);
  const paymentDueDate = parseDateStringToIso(dueDateRaw);

  const totalStatementAmount = matchAmountAfterKeywords(text, [
    /(?:Total\s*(?:Amount\s*)?Due|Total\s*Payment\s*Due|Statement\s*Balance)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const totalOutstandingAmount = matchAmountAfterKeywords(text, [
    /(?:Total\s*Outstanding(?:\s*Balance)?|Current\s*Outstanding)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const minimumAmountDue = matchAmountAfterKeywords(text, [
    /(?:Minimum\s*(?:Amount\s*)?Due|Min\.?\s*Due)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const previousBalance = matchAmountAfterKeywords(text, [
    /(?:Previous\s*Balance|Opening\s*Balance)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const newTransactionsAmount = matchAmountAfterKeywords(text, [
    /(?:Purchases|New\s*Transactions|Debits|Current\s*Spends)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const paymentsAndCredits = matchAmountAfterKeywords(text, [
    /(?:Payments\s*(?:&|and)?\s*Credits|Credits\s*Received)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const availableRewardPoints = matchAmountAfterKeywords(text, [
    /(?:Available\s*(?:Reward\s*)?Points|Closing\s*(?:Reward\s*)?Points|Total\s*Reward\s*Points|Points\s*Balance)\s*[:\-]?\s*([\d,]+)/i,
  ]);

  const rewardPointsEarned = matchAmountAfterKeywords(text, [
    /(?:Points\s*Earned|Earned\s*(?:This\s*Month|Points))\s*[:\-]?\s*([\d,]+)/i,
  ]);

  const redeemedPoints = matchAmountAfterKeywords(text, [
    /(?:Points\s*Redeemed|Redeemed\s*Points)\s*[:\-]?\s*([\d,]+)/i,
  ]);

  const expiringPoints = matchAmountAfterKeywords(text, [
    /(?:Points\s*Expiring|Expiring\s*Points)\s*[:\-]?\s*([\d,]+)/i,
  ]);

  const rewardExpiryRaw = matchStringAfterKeywords(text, [
    /(?:Points\s*Expir(?:y|ing)\s*(?:Date|On)|Reward\s*Expir(?:y|ation)\s*Date)\s*[:\-]?\s*([0-9]{1,2}[\s/-][A-Za-z0-9]{2,9}[\s/-][0-9]{2,4})/i,
  ]);
  const rewardExpiryDate = parseDateStringToIso(rewardExpiryRaw);
  const rewardExpiryDisclosed = Boolean(rewardExpiryDate || expiringPoints !== null);

  const periodMatch = text.match(
    /(?:Statement\s*Period|Billing\s*Period)\s*[:\-]?\s*([0-9]{1,2}[\s/-][A-Za-z0-9]{2,9}[\s/-][0-9]{2,4})\s*(?:to|-|–)\s*([0-9]{1,2}[\s/-][A-Za-z0-9]{2,9}[\s/-][0-9]{2,4})/i
  );
  const statementPeriodStart = periodMatch ? parseDateStringToIso(periodMatch[1]) : '';
  const statementPeriodEnd = periodMatch ? parseDateStringToIso(periodMatch[2]) : '';

  const derivedPeriodKey =
    (statementPeriodEnd || statementDate || paymentDueDate || '2027-01-01').slice(0, 7);

  if (method === 'ocr') {
    confidenceNotes.push(
      'Extracted using local OCR fallback (scanned PDF). Please double-check all amounts and dates.'
    );
  }
  if (totalStatementAmount === null) {
    confidenceNotes.push('Total statement amount could not be automatically located — please enter manually.');
  }
  if (!paymentDueDate) {
    confidenceNotes.push('Payment due date was not matched — please confirm before saving.');
  }
  if (!rewardExpiryDisclosed) {
    confidenceNotes.push('Reward points expiration was not disclosed in this PDF (will display as Unavailable).');
  }

  return {
    cardholderName,
    lastFour,
    bankName,
    statementDate,
    statementPeriodStart,
    statementPeriodEnd,
    statementPeriodKey: derivedPeriodKey,
    totalOutstandingAmount,
    totalStatementAmount,
    minimumAmountDue,
    paymentDueDate,
    previousBalance,
    newTransactionsAmount,
    paymentsAndCredits,
    rewardPointsEarned,
    availableRewardPoints,
    redeemedPoints,
    expiringPoints,
    rewardExpiryDate,
    rewardExpiryDisclosed,
    extractionMethod: method,
    rawText: text,
    confidenceNotes,
  };
}

export function extractKfsLoanFields(
  text: string,
  method: 'pdfjs' | 'ocr'
): ExtractedKfsLoan {
  const confidenceNotes: string[] = [];

  const lenderName =
    matchStringAfterKeywords(text, [
      /(?:Name\s*of\s*(?:the\s*)?(?:RE|Lender|Regulated\s*Entity|Bank|NBFC))\s*[:\-]?\s*([A-Za-z0-9\s.&,-]{3,50})/i,
    ]) || detectBankName(text);

  const borrowerName = matchStringAfterKeywords(text, [
    /(?:Name\s*of\s*(?:the\s*)?Borrower|Applicant\s*Name|Customer\s*Name)\s*[:\-]?\s*([A-Za-z][A-Za-z\s.]{2,45})/i,
  ]);

  const loanAccountRef = matchStringAfterKeywords(text, [
    /(?:Loan\s*(?:Account\s*)?(?:No|Number|Ref|Reference|ID)|Application\s*ID)\s*[:\-]?\s*([A-Z0-9-]{4,25})/i,
  ]);

  const sanctionedAmount = matchAmountAfterKeywords(text, [
    /(?:Sanctioned\s*(?:Loan\s*)?Amount|Loan\s*Amount|Principal\s*Amount)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const netDisbursedAmount = matchAmountAfterKeywords(text, [
    /(?:Net\s*Disbursed\s*Amount|Net\s*Amount\s*Disbursed|Disbursal\s*Amount)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const tenureMatch = text.match(/(?:Tenure\s*(?:of\s*Loan)?|Loan\s*Tenure)\s*[:\-]?\s*(\d{1,3})\s*(?:Months?|Mths?)/i);
  const tenureMonths = tenureMatch ? Number(tenureMatch[1]) : null;

  const instalmentsMatch = text.match(/(?:Number\s*of\s*(?:EPIs|EMIs|Instalments|Installments))\s*[:\-]?\s*(\d{1,3})/i);
  const totalEmis = instalmentsMatch ? Number(instalmentsMatch[1]) : tenureMonths;

  const emiAmount = matchAmountAfterKeywords(text, [
    /(?:EMI\s*Amount|Amount\s*of\s*(?:each\s*)?EPI|Monthly\s*Instalment|Installment\s*Amount)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const rateMatch = text.match(/(?:Rate\s*of\s*Interest|Interest\s*Rate|ROI)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
  const interestRateAnnual = rateMatch ? Number(rateMatch[1]) : null;

  const aprMatch = text.match(/(?:Annual\s*Percentage\s*Rate|APR)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
  const disclosedApr = aprMatch ? Number(aprMatch[1]) : null;

  const processingFee = matchAmountAfterKeywords(text, [
    /(?:Processing\s*Fee(?:s)?)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const gstTaxes = matchAmountAfterKeywords(text, [
    /(?:GST|Goods\s*(?:&|and)\s*Services\s*Tax|Applicable\s*Tax(?:es)?)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const insuranceCharges = matchAmountAfterKeywords(text, [
    /(?:Insurance\s*Charge(?:s)?|Credit\s*Shield|Loan\s*Insurance)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const otherMandatoryCharges = matchAmountAfterKeywords(text, [
    /(?:Other\s*(?:Mandatory\s*)?Charges|Stamp\s*Duty|Documentation\s*Charges)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const totalRepaymentAmount = matchAmountAfterKeywords(text, [
    /(?:Total\s*Amount\s*(?:to\s*be\s*)?Paid|Total\s*Repayment\s*Amount)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2}|[\d,]+)/i,
  ]);

  const commencementRaw = matchStringAfterKeywords(text, [
    /(?:Disbursement\s*Date|Commencement\s*Date|Sanction\s*Date|Loan\s*Date)\s*[:\-]?\s*([0-9]{1,2}[\s/-][A-Za-z0-9]{2,9}[\s/-][0-9]{2,4})/i,
  ]);
  const commencementDate = parseDateStringToIso(commencementRaw);

  const firstEmiRaw = matchStringAfterKeywords(text, [
    /(?:First\s*(?:EMI|EPI|Instalment)\s*Date|Commencement\s*of\s*Repayment)\s*[:\-]?\s*([0-9]{1,2}[\s/-][A-Za-z0-9]{2,9}[\s/-][0-9]{2,4})/i,
  ]);
  const firstEmiDate = parseDateStringToIso(firstEmiRaw);

  const finalEmiRaw = matchStringAfterKeywords(text, [
    /(?:Final\s*(?:EMI|EPI|Instalment)\s*Date|Maturity\s*Date|Last\s*EMI\s*Date)\s*[:\-]?\s*([0-9]{1,2}[\s/-][A-Za-z0-9]{2,9}[\s/-][0-9]{2,4})/i,
  ]);
  const finalEmiDate = parseDateStringToIso(finalEmiRaw);

  const penalCharges = matchStringAfterKeywords(text, [
    /(?:Penal\s*Charges?|Late\s*Payment\s*Charges?)\s*[:\-]\s*([^\n]{3,90})/i,
  ]);
  const prepaymentCharges = matchStringAfterKeywords(text, [
    /(?:Foreclosure|Prepayment\s*Charges?)\s*[:\-]\s*([^\n]{3,90})/i,
  ]);

  const interestMethod: ExtractedKfsLoan['interestMethod'] = /flat/i.test(text)
    ? 'flat'
    : /reducing|diminishing/i.test(text)
    ? 'reducing'
    : 'unknown';

  const repaymentFrequency: ExtractedKfsLoan['repaymentFrequency'] = /quarterly/i.test(text)
    ? 'Quarterly'
    : /weekly/i.test(text)
    ? 'Weekly'
    : 'Monthly';

  if (method === 'ocr') {
    confidenceNotes.push('Parsed via local OCR fallback. Carefully review every extracted figure.');
  }
  if (sanctionedAmount === null || emiAmount === null) {
    confidenceNotes.push('Some core figures (Sanctioned Amount or EMI) were not auto-detected — please complete manually before saving.');
  }
  if (netDisbursedAmount === null) {
    confidenceNotes.push('Net disbursed amount not detected — required for exact XIRR APR computation.');
  }

  return {
    lenderName,
    borrowerName,
    loanAccountRef,
    sanctionedAmount,
    netDisbursedAmount,
    tenureMonths,
    totalEmis,
    emiAmount,
    repaymentFrequency,
    interestRateAnnual,
    interestMethod,
    disclosedApr,
    processingFee,
    gstTaxes,
    insuranceCharges,
    otherMandatoryCharges,
    totalRepaymentAmount,
    commencementDate,
    firstEmiDate,
    finalEmiDate,
    penalCharges,
    prepaymentCharges,
    extractionMethod: method,
    rawText: text,
    confidenceNotes,
  };
}

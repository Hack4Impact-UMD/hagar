import {
  REPORT_DATA_KEY,
  REPORT_PRINT_PATH,
  REPORT_READY_ATTRIBUTE,
} from "@repo/common";
import type { ReportPrintData } from "@repo/common";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import type { LaunchOptions } from "puppeteer-core";

// Charts are drawn by the frontend in a browser, so a PDF has to come from a
// browser too. A page that never signals ready is a bug, not something to wait
// out, so this stays well under the function's own timeout.
const READY_TIMEOUT_MS = 30_000;

const MAC_CHROME =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const isEmulator = () => process.env.FUNCTIONS_EMULATOR === "true";

/**
 * Where the print page is served from. Locally that is the Vite dev server,
 * which the emulated function can reach on localhost. Deployed, it is Hosting,
 * which serves the same build users get.
 */
function printOrigin(): string {
  const override = process.env.REPORT_PRINT_ORIGIN;
  if (override) return override;
  if (isEmulator()) return "http://127.0.0.1:5173";
  return `https://${process.env.GCLOUD_PROJECT}.web.app`;
}

async function launchOptions(): Promise<LaunchOptions> {
  if (!isEmulator()) {
    return {
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
    };
  }

  // The bundled Chromium is built for Linux, so it can't run on a developer's
  // machine; use a locally installed Chrome instead.
  const executablePath =
    process.env.CHROME_PATH ??
    (process.platform === "darwin" ? MAC_CHROME : undefined);
  if (!executablePath) {
    throw new Error(
      "Set CHROME_PATH to a Chrome or Chromium executable to generate reports locally.",
    );
  }
  return { executablePath, headless: true };
}

/**
 * Prints a report to a PDF by loading the app's print page in a headless
 * browser. The data is set on the page before any of its scripts run, so the
 * browser never signs in or calls the API, and the print page can be public.
 */
export async function renderReportPdf(data: ReportPrintData): Promise<Buffer> {
  const browser = await puppeteer.launch(await launchOptions());
  try {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument(
      (key: string, value: ReportPrintData) => {
        Reflect.set(globalThis, key, value);
      },
      REPORT_DATA_KEY,
      data,
    );
    await page.goto(new URL(REPORT_PRINT_PATH, printOrigin()).href, {
      waitUntil: "networkidle0",
    });
    await page.waitForSelector(`html[${REPORT_READY_ATTRIBUTE}]`, {
      timeout: READY_TIMEOUT_MS,
    });

    const pdf = await page.pdf({
      format: "Letter",
      printBackground: true,
      // The print page sizes its own pages with `@page`.
      preferCSSPageSize: true,
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

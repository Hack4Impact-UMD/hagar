import { initializeApp } from "firebase-admin/app";
import { setGlobalOptions } from "firebase-functions";
import { onRequest } from "firebase-functions/https";
import { createApp } from "@backend/app.ts";

initializeApp();

// Caps concurrent containers so an unexpected traffic spike degrades
// performance instead of the bill. Raise it when you need the throughput.
setGlobalOptions({ region: "us-central1", maxInstances: 10 });

// Taking a report prints it in a headless Chromium, which needs far more memory
// than the default and can run for a while. The setting applies to the whole
// API, so every request runs on the larger instance.
export const api = onRequest(
  { memory: "2GiB", timeoutSeconds: 120 },
  createApp(),
);

export type { AppRouter } from "@backend/routers/index.ts";

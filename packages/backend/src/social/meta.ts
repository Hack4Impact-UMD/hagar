import { fileURLToPath } from "node:url";
import { type } from "arktype";
import { getFirestore } from "firebase-admin/firestore";
import {
  MetaPlatform,
  MetaFollowerSnapshot,
  MetaAccountDay,
  MetaAccount,
  MetaPostSnapshot,
  MetaPostMetric,
  StoredMetaPostRecord,
  MetaPostRecord,
} from "@common/meta.ts";

type APIInsights = {
  data: {
    name: string;
    values?: { value: any; end_time?: string }[];
    total_value?: {
      value?: number;
      breakdowns?: {
        results?: { dimension_values: string[]; value: number }[];
      }[];
    };
  }[];
};

type APIAccount = {
    platform: MetaPlatform; 
    id: string; 
    region: MetaAccount["region"];
    token: string;
};

const GRAPH = "https://graph.facebook.com/v27.0";
const millisecInDay = 86_400_000;

//Remember to replace the pageid here with company's page num because I don't think I have D:
const PAGE_REGIONS: Record<string, MetaAccount["region"]> = {
  INSERT_US_PAGE_ID_HERE: "US",
};

//Don't have API key yet either to put into local env file
function userToken(): string {
  if (!process.env.META_ACCESS_TOKEN) {
    try {
      process.loadEnvFile(
        fileURLToPath(new URL("../../.env.local", import.meta.url)),
      );
    } catch {}
  }
  const t = process.env.META_ACCESS_TOKEN;
  if (!t)
    throw new Error("META_ACCESS_TOKEN missing in packages/backend/.env.local");
  return t;
}



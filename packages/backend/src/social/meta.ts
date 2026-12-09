import { fileURLToPath } from "node:url";
import { type } from "arktype";
import { getFirestore } from "firebase-admin/firestore";
import {
  MetaPlatform,
  MetaAccountDay,
  MetaAccount,
  MetaPostSnapshot,
  StoredMetaPostRecord,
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

type APIPost = {
  id: string;
  caption: string;
  permalink: string;
  postedAt: string;
  likes: number;
  comments: number;
  shares: number;
  links: string[];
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
    } catch {
      //empty because specific errors errors can be throw w/ location
    }
  }
  const t = process.env.META_ACCESS_TOKEN;
  if (!t)
    throw new Error("META_ACCESS_TOKEN missing in packages/backend/.env.local");
  return t;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

//Getting with retries on rate limits or transient errors
async function graph<T>(
  pathOrUrl: string,
  token: string,
  params: Record<string, string | number> = {},
): Promise<T> {
  const url = pathOrUrl.startsWith("https://")
    ? new URL(pathOrUrl)
    : new URL(`${GRAPH}/${pathOrUrl}`);
  for (const [k, v] of Object.entries(params))
    url.searchParams.set(k, String(v));

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body: any = await res.json().catch(() => ({}));
    if (res.ok && !body.error) return body as T;

    const code: number | undefined = body.error?.code;
    const retryable =
      res.status === 429 ||
      res.status >= 500 ||
      body.error?.is_transient ||
      [2, 4, 17, 32, 613].includes(code ?? 0) ||
      (code !== undefined && code >= 80000 && code <= 80014);
    if (!retryable || attempt >= 3) {
      throw Object.assign(
        new Error(
          `Meta error ${res.status} (code ${code}) : ${body.error?.message}`,
        ),
        { status: res.status },
      );
    }
    await sleep(Math.min(120_000, 2000 * 2 ** attempt));
  }
}

async function graphAll<T>(
  path: string,
  token: string,
  params: Record<string, string | number>,
) {
  let page = await graph<{ data: T[]; paging?: { next?: string } }>(
    path,
    token,
    params,
  );
  const all = [...page.data];
  while (page.paging?.next) {
    page = await graph(page.paging.next, token);
    all.push(...page.data);
  }
  return all;
}

async function graphOrUndef<T>(
  ...args: Parameters<typeof graph<T>>
): Promise<T | undefined> {
  try {
    return await graph<T>(...args);
  } catch (e) {
    if ((e as { status?: number }).status === 400) return undefined;
    throw e;
  }
}

const metaDate = (s: string) =>
  new Date(s.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")).toISOString();
const num = (v: unknown) =>
  typeof v === "number" && v >= 0 ? Math.round(v) : 0;
let accountsCache: APIAccount[] | undefined;

async function loadAccounts(): Promise<APIAccount[]> {
  if (accountsCache) return accountsCache;
  const accounts: APIAccount[] = [];
  for (const [pageId, region] of Object.entries(PAGE_REGIONS)) {
    const page = await graph<{
      access_token?: string;
      instagram_business_account?: { id: string };
    }>(pageId, userToken(), {
      fields: "access_token,instagram_business_account{id}",
    });
    const token = page.access_token ?? userToken();
    accounts.push({ platform: "Facebook", id: pageId, region, token });
    if (page.instagram_business_account) {
      accounts.push({
        platform: "Instagram",
        id: page.instagram_business_account.id,
        region,
        token,
      });
    }
  }
  return (accountsCache = accounts);
}

async function findAccount(
  platform: MetaPlatform,
  id: string,
): Promise<APIAccount> {
  const account = (await loadAccounts()).find(
    (a) => a.platform === platform && a.id === id,
  );
  if (!account)
    throw new Error(
      `${platform} account ${id} is not linked to a configured Page`,
    );
  return account;
}

async function facebookDays(
  a: APIAccount,
  from: number,
): Promise<MetaAccountDay[]> {
  const fields = {
    page_media_view: "views",
    page_total_media_view_unique: "reach",
    page_post_engagements: "engagements",
  } as const;
  const res = await graph<APIInsights>(`${a.id}/insights`, a.token, {
    metric: Object.keys(fields).join(","),
    period: "day",
    since: Math.floor(from / 1000),
    until: Math.floor(Date.now() / 1000),
  });
  const byDate = new Map<string, MetaAccountDay>();
  for (const metric of res.data) {
    const key = fields[metric.name as keyof typeof fields];
    for (const v of metric.values ?? []) {
      if (!key || !v.end_time) continue;
      const end = Date.parse(metaDate(v.end_time));
      if (end > Date.now()) continue;
      const date = new Date(end - millisecInDay).toISOString().slice(0, 10);
      const row = byDate.get(date) ?? {
        date,
        views: 0,
        reach: 0,
        engagements: 0,
      };
      row[key] = num(v.value);
      byDate.set(date, row);
    }
  }
  return [...byDate.values()];
}

async function instagramDays(
  a: APIAccount,
  from: number,
  today: number,
): Promise<MetaAccountDay[]> {
  const days: MetaAccountDay[] = [];
  for (let start = from; start < today; start += millisecInDay) {
    const res = await graph<APIInsights>(`${a.id}/insights`, a.token, {
      metric: "views,reach,total_interactions",
      metric_type: "total_value",
      period: "day",
      since: Math.floor(start / 1000),
      until: Math.floor((start + millisecInDay) / 1000),
    });
    const get = (name: string) =>
      num(res.data.find((m) => m.name === name)?.total_value?.value);
    days.push({
      date: new Date(start).toISOString().slice(0, 10),
      views: get("views"),
      reach: get("reach"),
      engagements: get("total_interactions"),
    });
  }
  return days;
}

async function followerCountries_(
  a: APIAccount,
  followers: number,
): Promise<Record<string, number> | undefined> {
  let raw: [string, unknown][] = [];
  if (a.platform === "Facebook") {
    const res = await graphOrUndef<APIInsights>(`${a.id}/insights`, a.token, {
      metric: "page_follows_country",
      period: "day",
    });
    const latest = res?.data[0]?.values?.at(-1)?.value;
    if (latest && typeof latest === "object") raw = Object.entries(latest);
  } else if (followers >= 100) {
    const res = await graphOrUndef<APIInsights>(`${a.id}/insights`, a.token, {
      metric: "follower_demographics",
      period: "lifetime",
      metric_type: "total_value",
      breakdown: "country",
    });
    const results = res?.data[0]?.total_value?.breakdowns?.[0]?.results ?? [];
    raw = results.map((r) => [r.dimension_values[0] ?? "", r.value]);
  }
  const out: Record<string, number> = {};
  for (const [country, n] of raw) if (country) out[country] = num(n);
  return Object.keys(out).length > 0 ? out : undefined;
}

async function saveAccount(a: APIAccount): Promise<void> {
  const col = getFirestore().collection("meta-accounts");
  const found = await col
    .where("platform", "==", a.platform)
    .where("platformAccountID", "==", a.id)
    .limit(1)
    .get();
  const doc = found.docs[0];
  const old = doc?.data() as MetaAccount | undefined;
  const profile = await graph<{
    name?: string;
    username?: string;
    followers_count?: number;
    fan_count?: number;
  }>(a.id, a.token, {
    fields:
      a.platform === "Facebook"
        ? "name,followers_count,fan_count"
        : "name,username,followers_count",
  });
  const followers = profile.followers_count ?? profile.fan_count;
  if (followers === undefined)
    throw new Error(`No follower count for ${a.platform} ${a.id}`);

  const today = Math.floor(Date.now() / millisecInDay) * millisecInDay;
  const lastDate = old?.days
    .map((d) => d.date)
    .sort()
    .at(-1);
  const from = lastDate
    ? Date.parse(lastDate) - 3 * millisecInDay
    : today - 30 * millisecInDay;
  const days =
    a.platform === "Facebook"
      ? await facebookDays(a, from)
      : await instagramDays(a, from, today);

  const byDate = new Map((old?.days ?? []).map((d) => [d.date, d]));
  for (const d of days) byDate.set(d.date, d);

  const now = new Date().toISOString();
  const snapshots = old?.followerSnapshots ?? [];
  const followerCountries =
    (await followerCountries_(a, followers)) ?? old?.followerCountries;

  const record = {
    platform: a.platform,
    region: a.region,
    platformAccountID: a.id,
    name: profile.name ?? profile.username ?? a.id,
    lastFetchedAt: now,
    followerSnapshots:
      snapshots.at(-1)?.followers === followers
        ? snapshots
        : [...snapshots, { followers, fetchedAt: now }],
    ...(followerCountries ? { followerCountries } : {}),
    days: [...byDate.values()].sort((x, y) => x.date.localeCompare(y.date)),
  };
  const checked = MetaAccount(record);
  if (checked instanceof type.errors) throw new Error(checked.summary);
  await (doc?.ref ?? col.doc()).set(record);
}

const FB_ATT = "unshimmed_url,url,target{url}";
const FB_FIELDS =
  `id,message,created_time,permalink_url,attachments{${FB_ATT},subattachments{${FB_ATT}}},` +
  "reactions.summary(true).limit(0),comments.summary(true).limit(0),shares";
const IG_FIELDS =
  "id,caption,media_product_type,permalink,timestamp,like_count,comments_count";
const URL_RE = /https?:\/\/[^\s<>"]+/g;

function attachmentLinks(att: any): string[] {
  return [
    att.unshimmed_url,
    att.target?.url,
    att.url,
    ...(att.subattachments?.data ?? []).flatMap(attachmentLinks),
  ].filter(Boolean);
}

function facebookPost(p: any): APIPost {
  const caption: string = p.message ?? "";
  return {
    id: p.id,
    caption,
    permalink: p.permalink_url ?? `https://www.facebook.com/${p.id}`,
    postedAt: metaDate(p.created_time),
    likes: num(p.reactions?.summary?.total_count),
    comments: num(p.comments?.summary?.total_count),
    shares: num(p.shares?.count),
    links: [
      ...(caption.match(URL_RE) ?? []),
      ...(p.attachments?.data ?? []).flatMap(attachmentLinks),
    ],
  };
}

function instagramPost(m: any): APIPost | undefined {
  if (m.media_product_type === "STORY") return undefined;
  const caption: string = m.caption ?? "";
  return {
    id: m.id,
    caption,
    permalink: m.permalink ?? `https://www.instagram.com/p/${m.id}/`,
    postedAt: metaDate(m.timestamp),
    likes: num(m.like_count),
    comments: num(m.comments_count),
    shares: 0,
    links: caption.match(URL_RE) ?? [],
  };
}

async function fetchPosts(a: APIAccount): Promise<APIPost[]> {
  if (a.platform === "Facebook") {
    const posts = await graphAll<any>(`${a.id}/published_posts`, a.token, {
      fields: FB_FIELDS,
      limit: 25,
    });
    return posts.map(facebookPost);
  }
  const media = await graphAll<any>(`${a.id}/media`, a.token, {
    fields: IG_FIELDS,
    limit: 50,
  });
  return media.flatMap((m) => instagramPost(m) ?? []);
}

async function fetchPost(
  a: APIAccount,
  id: string,
): Promise<APIPost | undefined> {
  if (a.platform === "Facebook")
    return facebookPost(await graph(id, a.token, { fields: FB_FIELDS }));
  return instagramPost(await graph(id, a.token, { fields: IG_FIELDS }));
}

function findUtmCode(links: string[]): string | undefined {
  for (const link of links) {
    try {
      let url = new URL(link.replace(/[).,;:!?'\]]+$/, ""));
      if (url.hostname.endsWith("facebook.com") && url.pathname === "/l.php") {
        const inner = url.searchParams.get("u");
        if (inner) url = new URL(inner);
      }
      const code = url.searchParams.get("utm_campaign");
      if (code && code.length <= 500) return code;
    } catch {
      //Skips malformed link
    }
  }
  return undefined;
}

async function fetchInsights(a: APIAccount, id: string) {
  const metrics =
    a.platform === "Facebook"
      ? "post_media_view,post_total_media_view_unique"
      : "views,reach,shares,saved";
  const res = await graphOrUndef<APIInsights>(`${id}/insights`, a.token, {
    metric: metrics,
  });
  const get = (name: string): number | undefined => {
    const v = res?.data.find((m) => m.name === name)?.values?.[0]?.value;
    return typeof v === "number" ? num(v) : undefined;
  };
  return a.platform === "Facebook"
    ? {
        views: get("post_media_view"),
        reach: get("post_total_media_view_unique"),
      }
    : {
        views: get("views"),
        reach: get("reach"),
        shares: get("shares"),
        saves: get("saved"),
      };
}

async function savePost(a: APIAccount, post: APIPost): Promise<void> {
  const col = getFirestore().collection("meta-posts");
  const found = await col
    .where("platform", "==", a.platform)
    .where("platformPostID", "==", post.id)
    .limit(1)
    .get();
  const doc = found.docs[0];
  const old = doc?.data() as StoredMetaPostRecord | undefined;
  const prev = old?.snapshots.at(-1);

  const insights: {
    views?: number;
    reach?: number;
    shares?: number;
    saves?: number;
  } = await fetchInsights(a, post.id);
  const now = new Date().toISOString();

  const snapshot: MetaPostSnapshot = {
    fetchedAt: now,
    views: insights.views ?? prev?.views ?? 0,
    reach: insights.reach ?? prev?.reach ?? 0,
    likes: post.likes,
    comments: post.comments,
    shares:
      a.platform === "Instagram"
        ? (insights.shares ?? prev?.shares ?? 0)
        : post.shares,
    ...(a.platform === "Instagram"
      ? { saves: insights.saves ?? prev?.saves ?? 0 }
      : {}),
  };

  const keys = [
    "views",
    "reach",
    "likes",
    "comments",
    "shares",
    "saves",
  ] as const;
  const changed = !prev || keys.some((k) => prev[k] !== snapshot[k]);
  const snapshots = !old
    ? [snapshot]
    : changed
      ? [...old.snapshots, snapshot]
      : old.snapshots;

  const utmCode = findUtmCode(post.links);
  const record = {
    platform: a.platform,
    region: a.region,
    platformAccountID: a.id,
    platformPostID: post.id,
    caption: post.caption,
    permalink: post.permalink,
    ...(utmCode ? { utmCode } : {}),
    postedAt: post.postedAt,
    lastFetchedAt: now,
    snapshots,
  };
  const checked = StoredMetaPostRecord(record);
  if (checked instanceof type.errors)
    throw new Error(`Post ${post.id}: ${checked.summary}`);
  await (doc?.ref ?? col.doc()).set(record);
}

export async function syncAllMeta(): Promise<void> {
  for (const account of await loadAccounts()) {
    await syncAccount(account.platform, account.id);
  }
}

export async function syncAccount(
  platform: MetaPlatform,
  platformAccountID: string,
): Promise<void> {
  const account = await findAccount(platform, platformAccountID);
  await saveAccount(account);
  for (const post of await fetchPosts(account)) {
    await savePost(account, post);
  }
}

export async function syncPost(
  platform: MetaPlatform,
  platformPostID: string,
): Promise<void> {
  const db = getFirestore();
  let accountId: string;
  if (platform === "Facebook") {
    accountId = platformPostID.split("_")[0] ?? "";
  } else {
    const existing = await db
      .collection("meta-posts")
      .where("platform", "==", "Instagram")
      .where("platformPostID", "==", platformPostID)
      .limit(1)
      .get();
    const known = existing.docs[0]?.data().platformAccountID;
    if (!known) {
      throw new Error(
        `Instagram post ${platformPostID} not found; run syncAccount first`,
      );
    }
    accountId = known;
  }

  const accountDocs = await db
    .collection("meta-accounts")
    .where("platform", "==", platform)
    .where("platformAccountID", "==", accountId)
    .limit(1)
    .get();
  if (accountDocs.empty)
    throw new Error(`${platform} account ${accountId} is not synced yet`);

  const account = await findAccount(platform, accountId);
  const post = await fetchPost(account, platformPostID);
  if (post) await savePost(account, post);
}

import { type } from "arktype";
import { utcDateString } from "@common/dates.ts";
import { userRegion } from "@common/user.ts";

export const MetaPlatform = type("'Facebook' | 'Instagram'");
const count = type("number.integer >= 0");

export const MetaFollowerSnapshot = type({
  followers: count,
  fetchedAt: utcDateString,
});
export const MetaAccountDay = type({
  date: /^\d{4}-\d{2}-\d{2}$/,
  views: count,
  reach: count,
  engagements: count,
});
export const MetaAccount = type({
  platform: MetaPlatform,
  region: userRegion,
  platformAccountID: "string >= 1",
  name: "string",
  lastFetchedAt: utcDateString,
  followerSnapshots: MetaFollowerSnapshot.array().atLeastLength(1),
  "followerCountries?": { "[string]": count },
  days: MetaAccountDay.array(),
});
export const MetaPostSnapshot = type({
  fetchedAt: utcDateString,
  views: count,
  reach: count,
  likes: count,
  comments: count,
  shares: count,
  "saves?": count,
});
export const MetaPostMetric = MetaPostSnapshot.omit("fetchedAt").keyof();
export const StoredMetaPostRecord = type({
  platform: MetaPlatform,
  region: userRegion,
  platformAccountID: "string >= 1",
  platformPostID: "string >= 1",
  caption: "string",
  permalink: "string.url",
  "utmCode?": "1 <= string <= 500",
  postedAt: utcDateString,
  lastFetchedAt: utcDateString,
  snapshots: MetaPostSnapshot.array().atLeastLength(1),
});
export const MetaPostRecord = type({ metaPostId: "string >= 1" }).and(
  StoredMetaPostRecord,
);

export type MetaPlatform = typeof MetaPlatform.infer;
export type MetaFollowerSnapshot = typeof MetaFollowerSnapshot.infer;
export type MetaAccountDay = typeof MetaAccountDay.infer;
export type MetaAccount = typeof MetaAccount.infer;
export type MetaPostSnapshot = typeof MetaPostSnapshot.infer;
export type MetaPostMetric = typeof MetaPostMetric.infer;
export type StoredMetaPostRecord = typeof StoredMetaPostRecord.infer;
export type MetaPostRecord = typeof MetaPostRecord.infer;

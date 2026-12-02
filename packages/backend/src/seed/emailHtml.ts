import type { UserRegion } from "@repo/common";

/**
 * A demo newsletter laid out the way email platforms send them: a 600px
 * table with inline styles, since mail clients ignore most stylesheets. It is
 * long enough to scroll, so the preview's scrolling can be tried out. Links
 * carry the email's first UTM code, as real campaign links do.
 */
export function emailHtml({
  name,
  region,
  utmCodes,
}: {
  name: string;
  region: UserRegion;
  utmCodes: readonly string[];
}): string {
  const greeting = region === "New Zealand" ? "Kia ora" : "Dear friend";
  const utm = utmCodes[0];
  const link = (path: string) =>
    utm === undefined
      ? `https://example.com/${path}`
      : `https://example.com/${path}?utm_source=newsletter&utm_medium=email&utm_campaign=${utm}`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
</head>
<body style="margin:0;padding:0;background:#f4f1ec;font-family:Helvetica,Arial,sans-serif;color:#2b2b2b;">
<div style="display:none;max-height:0;overflow:hidden;">Stories of recovery from our ${region} community, and how you can help this season.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden;">
  <tr><td style="padding:20px 32px;border-bottom:1px solid #eee3d9;">
    <span style="font-size:22px;font-weight:bold;color:#c75c3b;letter-spacing:0.5px;">hagar</span>
    <span style="float:right;font-size:12px;color:#8a8a8a;line-height:28px;">${region}</span>
  </td></tr>
  <tr><td style="background:#c75c3b;padding:48px 32px;text-align:center;">
    <p style="margin:0 0 8px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#f6d9ce;">${name}</p>
    <h1 style="margin:0;font-size:30px;line-height:1.25;color:#ffffff;">Every survivor deserves a path home</h1>
  </td></tr>
  <tr><td style="padding:32px;font-size:16px;line-height:1.6;">
    <p style="margin:0 0 16px;">${greeting},</p>
    <p style="margin:0 0 16px;">Thank you for standing with survivors of trafficking and abuse. Because of supporters like you, more people than ever are getting the long-term care they need to heal, learn and rebuild their lives.</p>
    <p style="margin:0 0 24px;">Here is a look at what your generosity made possible over the past few months.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
      <tr>
        <td width="33%" style="padding:16px 8px;text-align:center;background:#faf6f1;border-radius:6px;">
          <div style="font-size:26px;font-weight:bold;color:#c75c3b;">412</div>
          <div style="font-size:13px;color:#6b6b6b;">survivors in care</div>
        </td>
        <td width="2%"></td>
        <td width="33%" style="padding:16px 8px;text-align:center;background:#faf6f1;border-radius:6px;">
          <div style="font-size:26px;font-weight:bold;color:#c75c3b;">1,280</div>
          <div style="font-size:13px;color:#6b6b6b;">counselling sessions</div>
        </td>
        <td width="2%"></td>
        <td width="33%" style="padding:16px 8px;text-align:center;background:#faf6f1;border-radius:6px;">
          <div style="font-size:26px;font-weight:bold;color:#c75c3b;">96</div>
          <div style="font-size:13px;color:#6b6b6b;">new jobs found</div>
        </td>
      </tr>
    </table>
    <h2 style="margin:0 0 12px;font-size:20px;color:#2b2b2b;">A story of recovery</h2>
    <p style="margin:0 0 16px;">When Mai first came to us, she had not been to school in four years. Today she is finishing a vocational course in hospitality and has started an apprenticeship at a local hotel. "I didn't think I would have a future," she told her caseworker. "Now I am planning one."</p>
    <p style="margin:0 0 28px;">Stories like Mai's take time, trust and steady support. Your gift helps us walk alongside each survivor for as long as it takes.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 28px;">
      <tr><td style="background:#c75c3b;border-radius:6px;">
        <a href="${link("give")}" style="display:inline-block;padding:14px 32px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">Give today</a>
      </td></tr>
    </table>
    <h2 style="margin:0 0 12px;font-size:20px;color:#2b2b2b;">Other ways to help</h2>
    <ul style="margin:0 0 16px;padding-left:20px;">
      <li style="margin-bottom:8px;"><a href="${link("volunteer")}" style="color:#c75c3b;">Volunteer</a> at an upcoming community event.</li>
      <li style="margin-bottom:8px;"><a href="${link("fundraise")}" style="color:#c75c3b;">Start a fundraiser</a> with friends, family or colleagues.</li>
      <li><a href="${link("share")}" style="color:#c75c3b;">Share this email</a> with someone who cares about this work.</li>
    </ul>
    <p style="margin:24px 0 0;">With gratitude,<br><strong>The Hagar ${region} team</strong></p>
  </td></tr>
  <tr><td style="padding:24px 32px;background:#faf6f1;font-size:12px;line-height:1.6;color:#8a8a8a;text-align:center;">
    You're receiving this email because you signed up for updates from Hagar ${region}.<br>
    <a href="https://example.com/preferences" style="color:#8a8a8a;">Update preferences</a> &middot; <a href="https://example.com/unsubscribe" style="color:#8a8a8a;">Unsubscribe</a>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

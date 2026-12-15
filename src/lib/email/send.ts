import "server-only";
import { siteUrl } from "../env";

/*
 * Transactional email through Resend. Copy follows the Figma "9 · Emails" frames (60g, 60h, 60i).
 * Without RESEND_API_KEY (local and early previews) the email is printed to the server log instead.
 */
type Mail = { to: string; subject: string; html: string; text: string; sender?: "billing" };

/** Billing emails (receipts, failed payments, trial ending) can come from their own address. Without EMAIL_FROM_BILLING they use the main sender. */
function fromAddress(sender?: Mail["sender"]) {
  const main = process.env.EMAIL_FROM ?? "Depod <hello@depod.cc>";
  return sender === "billing" ? (process.env.EMAIL_FROM_BILLING ?? main) : main;
}

export async function sendEmail({ sender, ...mail }: Mail) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[email] to=${mail.to} subject="${mail.subject}"\n${mail.text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: fromAddress(sender), ...mail }),
  });
  if (!res.ok) console.error(`[email] Resend failed ${res.status}: ${await res.text()}`);
}

const shell = (title: string, body: string) => `<!doctype html><html><body style="margin:0;background:#f7f7f7;font-family:Inter,Arial,sans-serif;color:#0a0a0a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e6e6e6;border-radius:24px">
<tr><td style="padding:40px">
<p style="margin:0 0 24px;font-size:20px;font-weight:600;letter-spacing:-0.3px">depod</p>
<h1 style="margin:0 0 12px;font-size:20px;font-weight:500">${title}</h1>
${body}
</td></tr></table>
<p style="margin:24px 0 0;font-size:12px;color:#b5b5b5">Depod · Unsubscribe from summaries in Preferences</p>
</td></tr></table></body></html>`;

const p = (s: string, muted = true) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.45;color:${muted ? "#8a8a8a" : "#0a0a0a"}">${s}</p>`;

/** 60g Verification code email. */
export function codeEmail(to: string, code: string): Mail {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  return {
    to,
    subject: `Your Depod code: ${spaced}`,
    html: shell(
      "Your sign-in code",
      p("Enter this code to finish signing in. It expires in 10 minutes.") +
        `<p style="margin:8px 0 24px;font-size:32px;font-weight:500;letter-spacing:4px">${spaced}</p>` +
        p("Didn't try to sign in? You can ignore this email. Nobody gets in without the code."),
    ),
    text: `Your sign-in code: ${spaced}\nEnter this code to finish signing in. It expires in 10 minutes.\nDidn't try to sign in? You can ignore this email. Nobody gets in without the code.`,
  };
}

/** Confirm it's you: the code for an important action (60g layout). */
export function confirmCodeEmail(to: string, code: string): Mail {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  return {
    to,
    subject: `Your Depod code: ${spaced}`,
    html: shell(
      "Confirm it's you",
      p("Enter this code in Depod to confirm a change to your account. It expires in 10 minutes.") +
        `<p style="margin:8px 0 24px;font-size:32px;font-weight:500;letter-spacing:4px">${spaced}</p>` +
        p("Didn't ask for this? Ignore this email and nothing changes. If you keep getting codes you didn't ask for, sign out everywhere in Security settings."),
    ),
    text: `Confirm it's you. Your code: ${spaced}\nEnter it in Depod to confirm a change to your account. It expires in 10 minutes.\nDidn't ask for this? Ignore this email and nothing changes.`,
  };
}

type SignIn = { device: string; browser: string; city: string | null; country: string | null; ip: string | null; at: Date };

/** 60h New sign-in alert. */
export function signInAlertEmail(to: string, s: SignIn): Mail {
  const place = [s.city, s.country].filter(Boolean).join(", ") || "Unknown";
  const time = s.at.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }) + " WAT";
  const rows: Array<[string, string]> = [
    ["Device", `${s.browser} on ${s.device}`],
    ["Location", `${place} (approximate)`],
    ["IP address", s.ip ?? "Unknown"],
    ["Time", time],
  ];
  const table = `<table role="presentation" width="100%" style="margin:0 0 24px;font-size:15px">${rows
    .map(([k, v]) => `<tr><td style="padding:6px 0;color:#8a8a8a;width:120px">${k}</td><td style="padding:6px 0">${v}</td></tr>`)
    .join("")}</table>`;
  const link = `${siteUrl()}/settings/security`;
  return {
    to,
    subject: "New sign-in to your Depod account",
    html: shell(
      "New sign-in to your account",
      p("Your Depod account was just signed in to from a new device.") +
        table +
        p("Was this you? You don't need to do anything.", false) +
        p("Wasn't you?") +
        `<a href="${link}" style="display:inline-block;background:#0a0a0a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:500;padding:10px 16px;border-radius:10px">Secure my account</a>`,
    ),
    text: `New sign-in to your Depod account\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\nWasn't you? Secure your account: ${link}`,
  };
}

/** 60i Security change email. `change` is e.g. { title: "Authenticator app removed", subject: "The authenticator app was removed from your Depod account", sentence: "The authenticator app was removed from your account", after: "Sign-in now uses email codes." } */
export function securityChangeEmail(to: string, change: { title: string; subject: string; sentence: string; after?: string }, s: Omit<SignIn, "ip">): Mail {
  const place = [s.city, s.country].filter(Boolean).join(", ");
  const day = s.at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
  const time = s.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  const line = `${change.sentence} on ${day} at ${time} from ${s.browser} on ${s.device}${place ? ` in ${place}` : ""}.${change.after ? ` ${change.after}` : ""}`;
  const link = `${siteUrl()}/settings/security`;
  return {
    to,
    subject: change.subject,
    html: shell(change.title, p(line) + `<a href="${link}" style="font-size:15px;color:#0a0a0a">Wasn't you?</a>`),
    text: `${change.title}\n${line}\nWasn't you? ${link}`,
  };
}

const button = (href: string, label: string) =>
  `<p style="margin:8px 0 0"><a href="${href}" style="display:inline-block;background:#0a0a0a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:500;padding:10px 16px;border-radius:10px">${label}</a></p>`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export const roleBlurb = (role: "editor" | "viewer") =>
  role === "editor" ? "You'll join as an Editor: add images, build bentos and comment with the team." : "You'll join as a Viewer: view, comment and react.";

/** 60b Invite email. The board thumbnails in Figma need public image URLs, so they wait for the CDN in Phase 8. */
export function inviteEmail(to: string, i: { inviter: string; workspace: string; role: "editor" | "viewer"; url: string }): Mail {
  const title = `${i.inviter} invited you to ${i.workspace}`;
  return {
    to,
    subject: `${title} on Depod`,
    html: shell(esc(title), p(esc(roleBlurb(i.role))) + button(i.url, "Accept invite")),
    text: `${title}.\n${roleBlurb(i.role)}\nAccept the invite: ${i.url}\nIt expires in 7 days.`,
  };
}

type SummaryItem = { kind: string; text: string };
/** 60c Daily summary: yesterday in one workspace. */
export function dailySummaryEmail(to: string, s: { workspace: string; items: SummaryItem[]; url: string }): Mail {
  const comments = s.items.filter((i) => i.kind === "comment" || i.kind === "reply").length;
  const locks = s.items.filter((i) => i.kind === "lock");
  const rest = s.items.filter((i) => i.kind !== "lock");
  const parts = [
    comments && `${comments} comment${comments === 1 ? "" : "s"}`,
    locks.length && `${locks.length} direction${locks.length === 1 ? "" : "s"}`,
  ].filter(Boolean);
  const subject = `Yesterday in ${s.workspace}${parts.length ? `: ${parts.join(", ")}` : ""}`;
  const lockBlocks = locks
    .map((l) => `<p style="margin:0 0 16px;padding:12px 14px;background:#f2f2f2;border-radius:10px;font-size:13px">🔒 ${esc(l.text)}</p>`)
    .join("");
  const lines = rest
    .slice(0, 12)
    .map((i) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.45;color:#0a0a0a">${esc(i.text)}</p>`)
    .join("");
  const more = rest.length > 12 ? p(`And ${rest.length - 12} more.`) : "";
  return {
    to,
    subject,
    html: shell(esc(`Yesterday in ${s.workspace}`), lockBlocks + lines + more + button(s.url, "Open Depod")),
    text: `${subject}\n\n${s.items.map((i) => `- ${i.text}`).join("\n")}\n\nOpen Depod: ${s.url}\nTurn these off in Preferences.`,
  };
}

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const row = (k: string, v: string) =>
  `<tr><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:13px;color:#8a8a8a">${k}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:13px;color:#0a0a0a">${esc(v)}</td></tr>`;

/** 60d Payment receipt. */
export function paymentReceiptEmail(
  to: string,
  r: { workspace: string; plan: string; members?: string; amountCents: number; paidAt: Date; card?: string; invoiceUrl: string },
): Mail {
  const month = r.paidAt.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const rows = [
    row("Plan", r.plan),
    r.members ? row("Members", r.members) : "",
    row("Paid", `${usd(r.amountCents)} on ${day(r.paidAt)}`),
    r.card ? row("Card", r.card) : "",
  ].join("");
  return {
    to,
    sender: "billing",
    subject: `Your Depod receipt for ${month}`,
    html: shell(
      "Payment received",
      p(`Thanks. Here's your receipt for ${esc(r.workspace)}.`) +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${rows}</table>` +
        button(r.invoiceUrl, "Download invoice"),
    ),
    text: `Payment received for ${r.workspace}.\nPlan: ${r.plan}\n${r.members ? `Members: ${r.members}\n` : ""}Paid: ${usd(r.amountCents)} on ${day(r.paidAt)}\n${r.card ? `Card: ${r.card}\n` : ""}Invoice: ${r.invoiceUrl}`,
  };
}

/** 60e Payment failed. */
export function paymentFailedEmail(to: string, f: { workspace: string; card?: string; graceUntil: Date; url: string }): Mail {
  const by = f.graceUntil.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const body = `We couldn't charge ${f.card ? `the ${f.card}` : "your card"} for ${f.workspace}. Update your card by ${by} to keep editing. After that the workspace becomes read-only until payment works. Nothing is deleted.`;
  return {
    to,
    sender: "billing",
    subject: "Your Depod payment didn't go through",
    html: shell("Your payment didn't go through", p(esc(body)) + button(f.url, "Update card")),
    text: `${body}\nUpdate card: ${f.url}`,
  };
}

/** 60f Trial ending. */
export function trialEndingEmail(to: string, t: { workspace: string; days: number; url: string }): Mail {
  const title = `Your Team trial ends in ${t.days} day${t.days === 1 ? "" : "s"}`;
  const body = `Choose a plan to keep roles, comments, reactions and the locked direction for ${t.workspace}. If you don't, the workspace moves to Free and anything above Free limits becomes read-only.`;
  return { to, sender: "billing", subject: title, html: shell(title, p(esc(body)) + button(t.url, "Choose a plan")), text: `${title}.\n${body}\nChoose a plan: ${t.url}` };
}

/** M2: someone on a phone asks for the link to open on a computer. */
export function computerLinkEmail(to: string, url: string): Mail {
  const body = "Here's the link you asked for. Open it on a computer to drop your references in and build your first bento.";
  return { to, subject: "Your Depod link", html: shell("Open Depod on a computer", p(body) + button(url, "Open Depod")), text: `${body}\n${url}` };
}

/** M4: an Enterprise enquiry, sent to the Depod team. */
export function enterpriseLeadEmail(to: string, l: { name: string; email: string; company: string; size: string; note: string }): Mail {
  const rows = [`Name: ${l.name}`, `Email: ${l.email}`, `Company: ${l.company}`, `Design team size: ${l.size}`, `Note: ${l.note || "—"}`];
  return {
    to,
    subject: `Enterprise enquiry: ${l.company}`,
    html: shell("Enterprise enquiry", rows.map((r) => p(esc(r), false)).join("")),
    text: rows.join("\n"),
  };
}

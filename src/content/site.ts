/*
 * Marketing copy. Headlines, features and questions come from Figma (M1–M5).
 * DRAFT: the FAQ answers (all but the first), the pricing answers and the Privacy and Terms text aren't in Figma yet.
 * They describe how Depod works today, and need Michael's review (and a lawyer's, for the legal pages) before launch.
 */
export const homeFaq: Array<[string, string]> = [
  ["Do I need an account to try it?", "No. Drop images on the demo above. You only sign up when you want to save or export."],
  [
    "Where are my images stored, and who can see them?",
    "In private storage, inside your workspace. Only people in that workspace can see them, plus anyone you send a view-only link to, plus any agent you approve. You can turn a link off at any time.",
  ],
  ["What can an AI agent see?", "Only the moodboards and projects you turn on in Settings › AI agents: their images and bento layout. Nothing else in your workspace."],
  ["Can an agent change my moodboards?", "No. Access is read-only. An agent can look, never add, move or delete."],
  [
    "Which agents work with Depod?",
    "Claude, Cursor, Claude Code and any app that supports MCP. Add the link and sign in to Depod to approve it, or use an access key.",
  ],
  ["Can I turn it off?", "Yes. Turn a board off, or revoke an agent or access key, any time in Settings › AI agents."],
  ["Is it on every plan?", "Yes. AI agent access is on all plans, Free included."],
  ["Can I export without the Depod mark?", "Yes, on Pro, Team and Enterprise. Exports on Free carry a small Made with Depod mark."],
  ["Does it work on my phone?", "The canvas works on a computer. On your phone, leave your email and we'll send you the link for later."],
  [
    "What about images I don't own?",
    "Collect references for your own work, the way you would in a private folder. If your work is on Depod and shouldn't be, send a takedown request and we'll look at it.",
  ],
  ["Can I cancel anytime?", "Yes. Your plan runs to the end of the period you paid for, then moves to Free. Nothing is deleted."],
];

export const pricingFaq: Array<[string, string]> = [
  ["Who counts as a paid seat?", "Owners and editors. Viewers can look and comment for free."],
  [
    "What happens if I cancel?",
    "Your plan runs to the end of the period you paid for, then moves to Free. You choose which 3 moodboards stay editable; the rest become read-only. Nothing is deleted.",
  ],
  ["What happens when the trial ends?", "The workspace moves to Free. Anything above Free limits is read-only until you choose a plan. Nothing is deleted."],
  ["Do you charge VAT?", "Prices are in US dollars. Any tax that applies where you are is shown at checkout."],
  ["Can I switch between monthly and yearly?", "Yes, from Plans in Settings. The new period starts when you switch."],
];

export type LegalSection = { id: string; title: string; body: string[] };

export const privacy: LegalSection[] = [
  {
    id: "collect",
    title: "What we collect",
    body: [
      "Your email address and name, so you can sign in and so teammates know who added what.",
      "The images you add, the moodboards, projects and bentos you make, and your comments and reactions.",
      "Basic usage and error information, so we can keep Depod working. We don't sell any of it.",
    ],
  },
  {
    id: "images",
    title: "Your images and where they're stored",
    body: [
      "Images are stored privately in your workspace. They're shown through short-lived links that only work for people who can open the moodboard.",
      "Images you try on the homepage stay in your browser until you sign up.",
    ],
  },
  {
    id: "who",
    title: "Who can see your moodboards",
    body: [
      "Your personal workspace is just for you. In a team workspace, everyone in the team can see its moodboards; owners decide who can edit.",
      "A share link gives a view-only copy to anyone who has it. You can turn it off at any time.",
      "AI agents you connect can read only the moodboards and projects you turn on.",
    ],
  },
  {
    id: "delete",
    title: "Deleting your account",
    body: [
      "Delete your account from Settings › Account. Your personal workspace and its files are deleted within 30 days. Moodboards you added to team workspaces stay with those teams.",
    ],
  },
  {
    id: "takedown",
    title: "Copyright and takedown requests",
    body: [
      "If your work is on Depod without your permission, tell us where it is through the contact form and we'll review it and remove it where it shouldn't be there.",
    ],
  },
  { id: "contact", title: "Contact", body: ["Questions about your data? Use the contact form and we'll reply within one working day."] },
];

export const terms: LegalSection[] = [
  {
    id: "using",
    title: "Using Depod",
    body: ["Depod is a canvas for collecting references and arranging them into bentos. Use it for lawful work, and keep your sign-in to yourself."],
  },
  {
    id: "content",
    title: "Your content",
    body: [
      "What you add stays yours. You give us permission to store it and show it to the people you share it with, so Depod can work.",
      "Only add images you're allowed to use for reference.",
    ],
  },
  {
    id: "plans",
    title: "Plans and payments",
    body: [
      "Paid plans renew each month or year until you cancel. Team is billed per owner and editor. If a payment doesn't go through, you have 7 days to update your card before the workspace becomes read-only.",
    ],
  },
  {
    id: "cancel",
    title: "Cancelling",
    body: ["Cancel from Settings › Billing. Your plan runs to the end of the period, then moves to Free. Nothing is deleted."],
  },
  {
    id: "takedown",
    title: "Copyright and takedown requests",
    body: ["Send a takedown request through the contact form, with a link to the moodboard and the work. We review every request."],
  },
  { id: "contact", title: "Contact", body: ["Use the contact form and we'll reply within one working day."] },
];

export const LEGAL_UPDATED = "26 Nov 2026";

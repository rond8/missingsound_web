# Getting Paid Legally in the Philippines — Full Guide
> For Missing Sound (`com.rdosio.missingsound`), v1.4.0+
>
> **Disclaimer:** This is practical guidance, not legal advice. Laws and
> platform policies change — verify critical points with a lawyer or
> accountant before you rely on them. Nothing here creates an
> attorney-client relationship.

---

## 0. TL;DR — the cheapest legal path

| Stage | What you do | Cost |
|---|---|---|
| **Now** | Manual GCash, fan/client pays musician directly. You never touch the money. | ₱0 |
| **Later** | Xendit (or PayMongo) for in-app collection + disbursements, with a 10–15% platform fee. | ₱0 upfront, ~3% + ₱11 per transaction (deducted from volume, not your pocket) |
| **When earning** | DTI business name + BIR registration, proper receipts, privacy compliance. | ~₱300–₱2,000+ one-time |

You never need to pay users out of pocket at any stage.

---

## 1. Where you stand today (manual GCash P2P)

Right now the app shows each musician's GCash number and the payer sends
money **directly, outside the app**. Legally this means:

- You are **not a money transmitter, e-money issuer, or payment gateway**.
  You hold no one's funds, so BSP (Bangko Sentral ng Pilipinas) licensing
  does not apply to you.
- Each payment is a **private transaction between two users**. Your role is
  a venue/noticeboard that introduced them.
- Your Terms must say this explicitly (see §6).

**Do NOT do these while on manual mode:**
- Collect money first and forward it later ("send to us and we'll pay the
  musician"). That makes you a money handler and triggers licensing, tax,
  and liability questions.
- Promise payouts, guarantees, or refunds you can't fund.
- Advertise "earn money on Missing Sound" as a guarantee — frame it as
  "get discovered and get booked; clients pay you directly."

---

## 2. Google Play policy (you're already live — this applies NOW)

Violations can get updates rejected or the listing removed. The rules that
matter for a marketplace app:

1. **Digital goods → Google Play Billing.** In-app purchases for digital
   content (virtual coins, tips, boosts, premium features) MUST use Play
   Billing. Google takes 15% on the first $1M/year, 30% after.
2. **Physical goods & real-world services → you may use external payment.**
   Paying a musician for a **live gig, rehearsal, or session work** is a
   real-world service, so GCash / Xendit / cash is allowed.
3. **Donations are restricted.** Only eligible nonprofits can collect
   donations in-app, and generally through Play Billing. Do NOT label
   payments as "donations." Call them **gig fees, bookings, or hire payments**.
4. **No deceptive claims.** Don't promise earnings, jobs, or payouts in the
   listing, screenshots, or in-app copy unless they're real and typical.

**Practical checklist for every release:**
- [ ] No new button sells digital goods outside Play Billing.
- [ ] Any "pay" language refers to real-world gig/hire services.
- [ ] Privacy policy link works (`privacy.html` is in the app — keep it
      updated as you add features like Maps (location) and mic recording).
- [ ] The Data safety form in Play Console matches reality (location,
      microphone, photos, contacts you access).

---

## 3. DTI business name (do it when bookings start flowing)

- Register at **dti.gov.ph → BNRS** (Business Name Registration System).
- Pick a territorial scope: barangay (~₱200–₱300), city/municipal, regional,
  or national (~₱1,000–₱2,000+). Fees change; the site shows current rates.
- Sole proprietor = you, doing business as "Missing Sound." No SEC
  incorporation needed at this stage.
- You need this before: Xendit/PayMongo live activation, BIR registration,
  opening a business bank account.

---

## 4. BIR tax (only matters once money moves)

This is the part people fear; it's manageable:

- **If YOU earn platform fees** (the 10–15% cut), that's your taxable
  income. Register as self-employed/professional with the BIR (Form 1901 at
  your RDO) and issue official receipts/invoices.
- **8% income tax option:** if gross annual sales/receipts are **₱3M or
  below**, you may elect a flat 8% on gross (in lieu of graduated income tax
  + VAT). Many freelancers use this. Confirm current thresholds with the BIR
  or an accountant.
- **Musicians are responsible for their own taxes** on gig income — state
  this in your Terms. You are not their employer or withholding agent in
  manual mode.
- **Withholding when you automate:** Xendit/PayMongo payouts to musicians
  generally don't require you to withhold if musicians are independent
  contractors below thresholds — but confirm with an accountant before
  large volumes.
- **Keep records from day one:** every fee, every payout, every receipt.
  The coin ledger in Supabase is a start, not a substitute for books.

---

## 5. Data Privacy Act of 2012 (NPC)

You process names, photos, locations, chat, and soon GCash numbers:

- [ ] Keep your **Privacy Notice** (`privacy.html`) accurate: what you
      collect (profile, location, mic, photos), why, who sees it (other
      users see GCash numbers — disclose this), and how to request deletion
      (you already have in-app Delete Account — good).
- [ ] Register with the **National Privacy Commission** if you meet their
      thresholds (employ ≥250 people, or process sensitive data of 1,000+).
      Even below thresholds, compliance with the law itself is mandatory.
- [ ] Appoint a **Data Protection Officer** (can be you) and publish contact
      details in the privacy notice.
- [ ] Supabase region + backups: know where user data lives; enable Point
      in Time Recovery when revenue justifies it.
- [ ] Breach response plan: NPC requires breach notification within 72
      hours when there's real risk of harm. Have the Play Console + Supabase
      access needed to assess scope fast.

---

## 6. Terms of Service essentials (write these before payouts)

Host a simple Terms page (same place as `privacy.html`) covering:

1. **What you are:** a discovery venue, not an employer, agent, or payment
   processor. Users contract directly with each other.
2. **Payments:** clients pay musicians directly via the musician's own
   GCash/details. You don't hold funds, don't guarantee payment, and take
   no cut in manual mode.
3. **No earnings promises:** gigs, bookings, and income are not guaranteed.
4. **Disputes:** musician/client resolve between themselves; you may (but
   need not) suspend accounts for fraud after investigation.
5. **Prohibited:** fraud, chargeback abuse, fake gigs, harassment, explicit
   content involving minors, any illegal activity.
6. **Fees (when automated):** state the platform fee % up front, who pays
   it, payout schedule (e.g. weekly), minimum payout, and refund handling.
7. **Termination:** you may remove listings/accounts that violate the rules.
8. **Governing law:** Philippines.

Also add a **Refund Policy** line: since payments are direct, refunds are
between payer and musician; state how cancellations should be handled
(e.g. 50% deposit norms are a private agreement, not your rule).

---

## 7. When you automate (Xendit/PayMongo checklist)

1. **Activate live mode:** DTI certificate + valid government ID (+ BIR
   2303 for sole proprietors on some gateways). Keep digital copies.
2. **Use test mode first** — both gateways offer free sandboxes. Build and
   test the full flow (collect → fee split → disburse) before going live.
3. **KYC your musicians:** collect each payee's full name + GCash/bank
   details in-app; verify against a valid ID for larger payouts. Start with
   small per-transaction limits.
4. **Disclose the fee** in-app before every payment (e.g. "₱500 gig · ₱50
   platform fee · musician receives ₱450 minus gateway charges").
5. **Payout schedule:** e.g. requests reviewed weekly, paid within 3 business
   days. Publish it; stick to it.
6. **Webhooks + ledger:** record every collection, fee, and disbursement
   (your `coin_ledger` pattern extends to a `peso_ledger`). Reconcile weekly.
7. **Refunds/chargebacks:** define who absorbs gateway fees on refunds
   (industry norm: the musician's payout is reduced accordingly).

---

## 8. GCash-specific notes (manual mode)

- Musicians should be **fully verified** (higher wallet/monthly limits);
  basic accounts hit caps fast. Link BSP-published limits in your FAQ.
- GCash-to-GCash transfers are typically free or a few pesos; cash-in via
  linked bank is usually free. Never ask users for OTPs — state clearly
  **in-app** that staff will never ask for OTPs or MPINs (scam prevention).
- Display format: `09xx xxx xxxx`. Never display full names + numbers
  together more than necessary; the profile already shows both, which is the
  user's choice when they fill the field.

---

## 9. Order of operations (recap)

1. [ ] Ship v1.4.0 with GCash field (done in-app, needs SQL run + release).
2. [ ] Publish Terms + Refund lines next to `privacy.html`.
3. [ ] Update Play Console Data safety form for mic/location/photos.
4. [ ] Get first bookings on manual GCash — ₱0 cost.
5. [ ] Register DTI name when bookings are regular (~₱300+).
6. [ ] BIR registration when fee/revenue starts.
7. [ ] Xendit test mode → fee model → live payouts.
8. [ ] NPC registration if/when thresholds hit; DPO + breach plan regardless.

*Last updated for v1.4.0. Re-check gateway pricing and Play policy pages
quarterly — both change without much notice.*

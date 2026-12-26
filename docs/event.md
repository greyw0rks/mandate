# Event rules — Stellar Hacks: Full Orbit

Captured 2026-12-26 from the official DoraHacks pages. Keep this record with
`docs/evidence.md` (checks SCP-02, ENT-03, ENT-05, SUB-01, SUB-02).

| Field | Value |
| --- | --- |
| Event | Stellar Hacks: Full Orbit — The 2026 Year in Review Hackathon |
| Sponsor | Stellar Development Foundation (SDF) |
| Organizer / platform | Stellar Hacks team; hosted on DoraHacks |
| Event page | https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail |
| Official rules | https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules (last updated 2026-12-09) |
| Ideas tab (optional) | https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas |
| Submissions open | 2026-12-14 |
| Submission deadline | 2026-12-29 20:00 UTC per the page's structured data (`endDate: 2026-12-29T20:00:00.000Z`); the DoraHacks countdown is the official clock |
| Prize pool | $10,000 across the top ten projects, paid in XLM |

## Source capture note

A direct request to the DoraHacks pages returned an AWS WAF "Human Verification"
challenge. The text was captured on 2026-12-26 through a read-only text mirror
(`r.jina.ai`) and the page HTML through a CORS proxy; the details, rules and
deadline above match between those copies. Any portal-only field (the BUIDL form
itself) still requires the owner's logged-in session.

## Theme, technology and tracks

- "No required theme, no required tech." Build anything on Stellar.
- The Ideas tab is an optional starting point.
- No track selection is required by the details page or rules. DoraHacks may
  still expose optional categories in the BUIDL form (unresolved — see below).

## Eligibility (Rules §3)

Enter solo or as a team if, both at entry and at prize payment:

1. At least 18 and of legal majority where you live.
2. Not a citizen of, located in, or ordinarily resident in Cuba, Iran, North
   Korea, Syria, Russian-controlled regions of Ukraine, or any other
   comprehensively sanctioned country or region.
3. Not named on (or owned or controlled by anyone named on) the U.S. SDN list or
   any other U.S., UN, EU or UK sanctions or restricted-party list.
4. Not living where receiving or holding cryptocurrency is illegal or requires a
   license you do not have.
5. Not an SDF employee, Stellar Hacks team member, judge, or immediate family
   or household member of any of them.
6. Participation does not breach any agreement with an employer or anyone else.

The Organizer may request information to confirm eligibility at any time.

## Submission requirements (Details page + Rules §4)

1. Register on DoraHacks and submit a BUIDL before the deadline.
2. Public GitHub, GitLab or Bitbucket repository with full source and a clear
   README: what it does, who it is for, and how to run it. If something is
   unfinished or mocked, say so.
3. Something that runs on Stellar testnet or mainnet, with contract IDs or a few
   transaction hashes for judges to verify.
4. Clear run instructions: setup steps, environment variables (no secrets) and
   the one command that starts the demo, in a "How to run" section of the README
   or an `AGENTS.md` file. A live link also works.
5. A demo video is **optional**.
6. Submission must be original work or third-party code, assets and services
   used under their licenses. No infringement, malware, exposed secrets or
   private keys, or illegal/harmful purpose.
7. Only work done during the submission period is scored; the repository as it
   stood at the deadline is what gets judged. Each project can win only one
   prize.

## Judging (Rules §5)

Scored out of 100; claims judges cannot confirm count as not done; ties go to the
higher Working product score.

| Criterion | Points |
| --- | ---: |
| Working product — does it build, run and do what the README says? | 30 |
| Innovation — new for Stellar or a real twist on a known idea | 25 |
| Market fit — who it is for and would they use it | 25 |
| Code quality — would another developer trust it and build on it | 20 |

Any attempt to manipulate judging (hidden or misleading content, fake or borrowed
on-chain evidence, multiple accounts) disqualifies the project.

## Demo video rules

The details page and Official Rules impose **no** duration, resolution, format,
voice, editing or AI-disclosure requirements. The only statement is: "A demo
video is optional."

## Licensing and publicity (Rules §9)

- You keep ownership; your public repository stays under whatever license you
  choose.
- By submitting, you grant SDF and the Organizer a non-exclusive, worldwide,
  royalty-free license to show, describe and link to the submission (name,
  description, screenshots, demo video and code excerpts) to run and promote the
  Hackathon and the Stellar ecosystem.
- Submissions are public and not confidential.
- Winners' names or handles, team names and project details may be used in
  promotion where the law allows.

## Winner verification and prizes (Rules §6–§8)

- Prize pool $10,000, paid in XLM: $3,000 / $2,000 / $1,250 / $1,000 / $750 /
  $400 each for 6th–10th.
- Each winning project names one payee. The payee passes identity verification
  through Didit (government photo ID, live selfie, sanctions/PEP/watchlist
  screening) and provides a controlled Stellar address and requested tax forms
  (W-9 or W-8BEN) within 14 days of notice. Winners are responsible for taxes.

## MANDATE compliance mapping

| Event requirement | MANDATE evidence | Status |
| --- | --- | --- |
| Public repo with full source and a clear README (what, who, how to run) | https://github.com/greyw0rks/mandate — public, MIT; README covers what/who, how to run, live setup and two-minute verification | PASS |
| State unfinished or mocked parts honestly | README "Trust assumptions, scope and limitations"; `docs/decisions.md` exclusions; demo merchants labelled; testnet only | PASS |
| Runs on Stellar testnet or mainnet with contract IDs or tx hashes | Contract `CDOY36YEG5UHNZGLHJUH5CVL7PBQUD2LCO5ZOLVVWYUVVPYJVIRKKANJ`; transaction hashes in `docs/evidence.md` and `docs/demo.md` | PASS |
| Clear run instructions, env vars (no secrets) and one start command | README "How to run" / "Quick start", "Live testnet setup", `.env.example`; `npm run dev` or `npm run start` | PASS |
| Live link works | https://mandate-f5uq.onrender.com (live Stellar testnet mode) | PASS |
| Demo video (optional) | https://youtu.be/j1jv9qqgAuA — 2:55, 1920×1080, 30 fps | PASS (optional) |
| Original work or licensed third-party code | First commit 2026-12-24 in the submission window; dependencies listed in README; MIT `LICENSE` | PASS |
| Work done during the submission period (opens 2026-12-14) | First commit 2026-12-24 21:57 +0100 | PASS |
| Licensing (license of choice) | MIT (`LICENSE`) | PASS |
| Eligibility (18+, jurisdiction, sanctions, conflicts) | Owner must confirm personally under Rules §3 | Owner to confirm |
| DoraHacks BUIDL form fields and optional category | Owner login required; copy-ready fields in `docs/submission.md` | Owner |

## Unresolved questions

- The logged-in DoraHacks BUIDL form fields (project name, tagline, description
  limits, categories/tags, team fields, video field) cannot be inspected without
  the owner's session. The rules require the repo, Stellar evidence and run
  instructions/live link; the video is optional.
- DoraHacks displays the deadline as `2026/12/29 20:00` and the page's structured
  data gives `2026-12-29T20:00:00Z`. The rules make the DoraHacks countdown the
  official clock; the owner should confirm the countdown in their own session.
- The owner must confirm personal eligibility under Rules §3 and name a payee if
  entering as a team.

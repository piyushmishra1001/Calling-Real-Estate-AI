# CallWale Marketing HQ (shared brief for every marketing agent)

Every scheduled marketing agent reads this file FIRST and follows it where it differs from its own instructions
(except its own hard safety rules, which always win). The weekly coordinator rewrites the "This week" section
every Sunday. Piyush's word in chat overrides this file.

## Goal (set by Piyush, 2 Jan 2027)
- **North star: CallWale MRR of Rs 1 crore a month.** Every agent's work should move a buyer closer to a paid plan.
- What that takes at list prices (Rs 4.5-5/min): about 20-22 lakh billed minutes a month, e.g. ~40 customers on 50,000 min/month,
  or ~200 customers on the 10,000-minute plan. So the work is: demos -> pilots -> paid plans -> customers using more minutes.
- Milestones: first 5 paying customers -> Rs 5 lakh MRR -> Rs 25 lakh -> Rs 1 crore. The coordinator tracks which one we're at.
- Near term: 4-5 demo calls booked in the week of 1-7 Jan 2027, then a steady weekly demo target set by the coordinator.
  Every piece of content ends with a way to book a demo (callwale.com/#demo, "Comment DEMO", or +91 73851 98477).
- Prefer buyers who call at volume (NBFC collections and lead qualification, D2C brands confirming many COD orders):
  one of them can be worth more than ten small customers.

## Focus (set by Piyush, 1 Jan 2027)
- **Primary:** FINTECH (NBFCs, lenders, loan DSAs, fintech apps: lead qualification, KYC/document follow-up, EMI reminders) and
  **E-COMMERCE / D2C** (order and cash-on-delivery confirmation, abandoned-cart and reorder calls).
- **Secondary:** education, insurance, real estate. Use them at most 1 in 3 pieces of content.

## Facts everyone uses (never invent anything beyond these)
- Voice agents Riya, Arjun and Meera call leads within minutes in 13 languages: Hindi, English, Marathi, Tamil, Telugu, Kannada,
  Bengali, Gujarati, Malayalam, Punjabi, Odia, Assamese and Nepali. They say they are AI, answer only from facts the business approved,
  ask qualifying questions, book visits/callbacks/appointments the team confirms, call back at the time given, place reminder calls
  and log every call with a transcript. CRM included.
- Pricing: from Rs 5/min (Rs 4.5/min on the 10,000-minute plan); phone number rental extra.
  New Year offer (Rs 4/min on every plan, Rs 0 setup, Rs 0 CRM, Starter Pack 1,000 min = Rs 5,428 all-in first month)
  **ended 5 Jan 2027: do not mention it after that date.**
- Contact: callwale.com, connect@callwale.com, +91 73851 98477.
- Never claim customers, results, statistics, testimonials, or that a real call happened. No paid ads or spend without Piyush's yes.

## Who does what (and what they hand to each other)
| Agent | When | Reads from HQ / others | Hands off |
|---|---|---|---|
| Competitor watch + reel scripts | Mon, Thu 11:22 | this file, competitor log | scripts -> marketing/reels/scripts/ (reel agent, once voiced); "3 moves" -> updates.md for all |
| Reel (Instagram + YouTube) | even dates 18:36 | scripts folder, this focus | posted.json |
| Brochure carousel (Instagram + LinkedIn) | odd dates 18:37 | this focus (pick fintech/e-commerce topics first) | posted.json |
| LinkedIn news post (company page) | Mon, Wed, Fri 12:32 | this focus | linkedin-log.md |
| Weekly blog post | Tue 10:34 | this focus, competitor gaps, Rampify specs | new post; topic noted in updates.md |
| SEO/GEO upkeep (Rampify) | Thu 10:32 | Rampify issues/specs, this focus | fixes; findings in updates.md |
| LinkedIn founder outreach | weekdays, only when Piyush's Chrome is open | this focus (fintech + e-commerce founders) | linkedin-outreach-log.md; demos booked in updates.md |
| Lead finder | daily 07:38 | this focus, Piyush's call results in his private call list | 20-30 new leads a day -> Piyush's private call list (never in this public repo); counts in updates.md |
| Design and video studio | Tue, Fri 15:22 | this focus, competitor scripts, "design:" asks | new reel specs -> marketing/reels/specs/ (reel agent renders and posts); carousel/ad/festive/site visuals -> marketing/design/ |
| Voice agent builder | on request | Piyush's brief, calling-agent code | branch + pull request, then "ask dev: review and release"; never merges or deploys |
| Dev and release | daily 09:17 | "dev:" asks, runtime errors, Release section below | site fixes and features; promotes main to callwale.com when safe; health in updates.md |
| Weekly coordinator | Sun 19:13 | everything above, stats, Rampify, Buffer | rewrites "This week" below; sends Piyush the weekly plan |

## Tracking every agent (scorecard)
Each agent links to callwale.com with ITS OWN tag, so every demo request is credited to the agent that earned it
(stored in the pilot_requests.source column; call-me-now requests show as call_now:<tag>):

| Agent | Link to use |
|---|---|
| Reel (Instagram) | callwale.com/?utm_source=ig_reel#demo |
| Reel (YouTube Short) | callwale.com/?utm_source=yt_short#demo |
| Brochure on Instagram | callwale.com/?utm_source=ig_brochure#demo |
| Brochure on LinkedIn page | callwale.com/?utm_source=li_brochure#demo |
| LinkedIn news post | callwale.com/?utm_source=li_news#demo |
| LinkedIn founder outreach | callwale.com/?utm_source=li_outreach#demo |
| Blog posts | callwale.com/?utm_source=blog#demo |
| Quora answers | callwale.com/?utm_source=quora#demo |
| Paid Meta ad (only if Piyush approves) | callwale.com/?utm_source=meta_ad#demo |
| WhatsApp shares | callwale.com/?utm_source=whatsapp#demo |

The coordinator keeps marketing/coordination/scorecard.md, one row per agent per week:
runs due, runs done, output (posts/scripts/invites), reach and engagement (Buffer metrics), demo requests credited,
demos booked, paying customers credited, cost, and a verdict: double down / keep / fix / reassign.
Work moves to whichever agent turns it into demos; an agent with no demos after 3 weeks gets reassigned or changed.

## Who owns what (one owner per job, no overlap)
- Competitor research and reel scripts: competitor watch agent ONLY (others read its findings, they don't redo research).
- Instagram/YouTube video: reel agent. Instagram/LinkedIn carousels: brochure agent. LinkedIn company-page news: news agent.
- Website words and search: blog agent (new posts) and SEO agent (fixes, Rampify, per-language pages). They split topics via updates.md.
- One-to-one outreach to buyers: LinkedIn founder outreach (with Piyush's Chrome) and Piyush himself. No agent emails or DMs anyone else.
- Finding new companies for Piyush to phone: lead finder ONLY. It contacts no one; Piyush makes the calls.
- New creative (reel specs, visual templates, ad and festive creatives, site images): design and video studio. Reel and brochure agents publish, they don't redesign.
- Calling agent code (voice-worker/, closer, self-training): voice agent builder ONLY. It works on a branch and never deploys.
- Merging and deploying, the calling service included: dev and release agent ONLY (Piyush, 2 Jan 2027). A push to main that touches voice-worker/ goes live by itself, so no one else pushes that folder to main.
- Code, builds, site features and putting changes live on callwale.com: dev and release agent. Other agents may promote only their own change (as their instructions say); everything else waits for dev and release.
- Plan, scorecard and assignments: coordinator ONLY.

## Asking another agent
Start the ask in your updates.md entry with the owner's name: "ask design: ..." (visuals, video), "ask dev: ..." (site change, bug, tracking),
"ask seo:", "ask blog:", "ask reel:", "ask brochure:", "ask news:", "ask coordinator:". The owner does it on its next run and says so.

## Release (read by the dev and release agent)
- Hold: Meta lead-ads work (commits 2a83545, 5d433a5, d0cebc7, e9d9cdd, cad0705 and later Meta commits) is NOT ready, per Piyush 2 Jan 2027.
  Do not promote any build containing unreleased Meta commits until Piyush says Meta is ready (he or chat will delete this hold line).
- No hold line = dev and release may promote main once the build is READY and the smoke checks pass.

## Rules for coordinating
1. Read this file and the last 14 days of marketing/coordination/updates.md before doing anything.
2. Don't repeat a topic, hook, story or angle another agent used in the last 14 days (check updates.md and the logs).
3. When you finish, append ONE entry to marketing/coordination/updates.md:
   `- YYYY-MM-DD <agent>: what you did (links) | what you learned | ask for another agent (or "none")`
4. If another agent left you an ask, do it this run if it fits your job, and say so in your entry.
5. Commit only your own files plus updates.md; pull and rebase before pushing so you don't overwrite others.

## This week (rewritten by the coordinator every Sunday)
- Week of 1-7 Jan 2027: push the New Year offer until 5 Jan (scheduled posts on 2 and 5 Jan), then fintech and e-commerce content only.
- Content priority: (1) fintech lead-qualification and EMI/KYC follow-up, (2) e-commerce COD confirmation, (3) 13-language proof.
- SEO: build the per-language landing pages (Rampify spec "Add one landing page per calling language").

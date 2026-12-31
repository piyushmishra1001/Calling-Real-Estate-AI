# CallWale SEO / GEO weekly log

## 2026-12-31

### Health check
- 200 and sensible content: /, /ai-calling, /industries/education, /industries/banking-finance, /industries/insurance, /blog, all 5 /blog/ posts in sitemap.xml (22 URLs), robots.txt, llms.txt, feed.xml (5 items), favicon.ico, brochure.pdf (PDF), IndexNow key file (key matches).
- Every page: one H1, meta description, canonical, JSON-LD parses.
- robots.txt: `User-Agent: * / Allow: /`, only app/account paths disallowed; no AI crawler blocked.
- Found: titles not under 60 chars on /blog/what-is-ai-calling (63) and /blog/loan-lead-qualification-questions (60). Fixed.
- Found: llms.txt said "English and Hindi today; other Indian languages are in testing" and did not list the 13 languages. Fixed.

### Search Console / Bing
- Not checked: this run was in the cloud with no access to Piyush's Chrome, so no Search Console or Bing Webmaster numbers. No indexing requested. Baseline for week-on-week comparison still missing.

### GEO check (web search, 31 Dec 2026)
CallWale / callwale.com appeared in none of the 8 searches.
- "CallWale AI": no callwale.com; results were unrelated "Call AI" apps (Product Hunt, App Store), CloudTalk, CallMate AI.
- "call wale": all about Wale the rapper.
- "AI calling agent India": Ringg AI (blog lists), Bolna (YC), MyOperator, Exotel, Oriserve, BotSense, VoiceCallingAI.
- "AI telecaller Hindi": caller.digital, Bolna, Retell AI, Salesforce Agentforce Voice, Sarvam, autocalls.ai, edesy, Ringg, MyOperator, Oriserve, SquadStack.
- "AI calling agent Tamil": edesy.in dominates (many pages), Retell AI, autocalls.ai, n8n template.
- "AI voice agent regional languages India": Bolna, Sarvam, ElevenLabs India, Haptik, AIM article.
- "AI voice agent for education India": Haptik, Meritto (Mio), ConvozenAI, edesy, caller.digital, JustCall.
- "AI calling for loan leads": Retell AI, ElevenLabs, Murf, SearchUnify, Sarvam (loan lead qualification), Bland, Tars, Lendflow (mostly US).

### Improvement
- (a)+(d) Fixed llms.txt language line to list all 13 languages and added callback/reminder/transcript fact; shortened metaTitles of two posts under 60 chars. Commit 60af3c1, promoted to production (live was 4ca6604, its direct parent), verified live at https://callwale.com/llms.txt.

### Ideas for next weeks
- Competitors win "Tamil"/regional-language queries with dedicated per-language pages (edesy). Consider per-language landing pages or a neutral regional-language comparison guide.

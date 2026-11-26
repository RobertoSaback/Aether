# Dossier Wise - Senior Frontend Engineer

Updated on 2026-11-24. Wise is a cross-border money transfer and multi-currency account company for people and businesses, listed in London and on Nasdaq.

## The company
- Product: moves money across borders and holds balances for individuals and businesses; it also sells infrastructure to banks through Wise Platform (partners named include UniCredit, Raiffeisen Bank, Capitec, OakNorth and Vivid).
- H1 FY27 update (12 Nov 2026): 16.2 million active customers (+21% year on year), cross-border volume of $141 billion (+24%), customer holdings of $43.5 billion (+28%). Source: [Wise search summary on H1 FY27](https://owners.wise.com/node/9641/pdf).
- Full year FY26 (25 Jun 2026): cross-border volume of $243 billion (+31%) and income before tax of $660.4 million. Source: [Wise FY26 results](https://finviz.com/news/364190/wise-group-plc-reports-full-year-2026-financial-results).
- Now: dual listing on Nasdaq (WSE) and London; reporting is moving to US GAAP and dollars.
- Engineering: job postings I read ask for React with JavaScript/TypeScript. The Consumer Onboarding posting also mentions Jest, Chromatic, Cypress, pnpm, GitHub Actions, and Next.js/monorepos as a bonus. See [[Interviews/Wise - Senior Frontend Engineer/Process|Process]]: your team uses React and TypeScript.
- Headcount: I did not find a reliable number.

## Articles and news
- [Wise Group plc reports Full Year 2026 Financial Results](https://finviz.com/news/364190/wise-group-plc-reports-full-year-2026-financial-results) (Finviz/GlobeNewswire, 2026-06-25): growth and profit figures show the business context; useful to mention the scale of volume the frontend supports.
- [Wise Group plc reports Q1 FY27 Results](https://finviz.com/news/369351/wise-group-plc-reports-q1-fy27-results) (Finviz, 2026-07-16): holdings up 31% to $41.2 billion; shows the push toward customers keeping money in Wise, not only sending it.
- [Wise Group plc reports Q2 FY27 Results](https://capital.com/en-eu/news/wise-group-plc-reports-q2-fy27-results) (Capital.com, Oct 2026): 78% of transfers instant and 49bps average price; speed and cost are the product's selling points. I could not open the page itself, so this comes from the search snippet.
- [Wise says quarterly volumes and income climb ahead of US listing](https://www.morningstar.co.uk/uk/news/AN_1776065050911477900/wise-says-quarterly-volumes-and-income-climb-ahead-of-us-listing.aspx) (Morningstar UK, date not confirmed): shows the US listing context, which brings more scrutiny on reliability and scale.

## Salary range
Typical: GBP 85K – 125K per year, gross, plus RSUs

All figures below are for London, United Kingdom, in GBP, per year, as a gross starting salary (the postings say "starting salary"), plus RSUs. They come from past Wise postings that have expired, not from your process; I found no pay figure for your specific opening.
- £85,000–£105,000 per year + RSUs: [Senior Frontend Engineer I - Investments Team](https://wise.jobs/job/senior-frontend-engineer-i-investments-team-in-london-jid-3126)
- £102,000–£125,000 per year + RSUs: [Senior Frontend Engineer - Consumer Onboarding](https://wise.jobs/job/senior-frontend-engineer-consumer-onboarding-in-london-jid-1080)
- £87,500–£111,000 per year (SEO Product team, listing as summarised by the search; I did not open it): [wise.jobs listing](https://wise.jobs/job/senior-frontend-engineer-seo-product-in-london-jid-3500)

The ranges differ by team and level. The postings do not say whether the amounts are before tax, though "starting salary" figures are normally gross. Your [[Preferences]] note states a minimum in USD per hour for freelance only, with no monthly or annual minimum, so there is nothing to compare against yet.

## Likely questions
Technical step: pairing session on a real component (from [[Interviews/Wise - Senior Frontend Engineer/Process|Process]]). The questions are my expectation, not confirmed by Wise.
1. Build or extend a React component while thinking aloud: how do you start? Hint: clarify requirements, define props and states first, then write it in small steps and keep talking.
2. How do you type this component in TypeScript (props, events, generics)? Hint: the team uses React and TypeScript; show precise types instead of `any`.
3. How would you make it accessible? Hint: your [[Design system notes]] say accessibility checks belong in CI, not in review; mention keyboard, labels and automated checks.
4. How do you handle forms, validation and error states for something like a money transfer? Hint: I found nothing in your notes on this; prepare an example of your own.
5. How would you test it? Hint: the Wise postings mention Jest and Cypress; I found nothing in your notes about testing.
6. How do you share styles and components across a product? Hint: from [[Design system notes]], tokens first, components second saved you two rewrites.
7. Tell me about a hard project and what you would do differently. Hint: you usually get this one, per [[Interview questions]]; pick one of the projects from [[Portfolio]] (the descriptions are not rewritten yet).
8. How do you do code review? Hint: it is on your own question list in [[Interview questions]]; have your answer ready, since the next step is a Code review.

## Questions to ask
- What does a normal day on the team look like? (from [[Interview questions]])
- How do you do code review here, and how does it work for the Code review step? (from [[Interview questions]])
- What would the component I pair on say about the code the team actually works on?
- How is the hybrid arrangement organised: how many office days, and in which office?
- How do you approach front-end performance and reliability for the web app?

## Preparation
- [ ] Practise building a small React + TypeScript component aloud, in 45–60 minutes
- [ ] Review typing patterns: props, events, generics, discriminated unions
- [ ] Prepare an accessibility example from your [[Design system notes]]
- [ ] Choose a hard-project story, and what you would do differently ([[Interview questions]])
- [ ] Finish rewriting the three project descriptions in [[Portfolio]]
- [ ] Read how Wise describes its engineering interviews (pair programming and front-end system design) on wise.jobs
- [ ] Ask Hannah what to prepare (editor, setup, language) and confirm the time, 2026-11-26 14:00
- [ ] Test your camera, audio and code environment the day before

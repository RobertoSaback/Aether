# Dossier Wise - Solutions Architect

Updated on 2026-11-24. Wise is a cross-border money transfer and multi-currency account company for people and businesses, listed in London and on Nasdaq.

## The company
- Product: moves money across borders and holds balances for individuals and businesses; it also sells infrastructure to banks through Wise Platform (partners named include UniCredit, Raiffeisen Bank, Capitec, OakNorth and Vivid).
- H1 FY27 update (12 Nov 2026): 16.2 million active customers (+21% year on year), cross-border volume of $141 billion (+24%), customer holdings of $43.5 billion (+28%). Source: [Wise search summary on H1 FY27](https://owners.wise.com/node/9641/pdf).
- Full year FY26 (25 Jun 2026): cross-border volume of $243 billion (+31%) and income before tax of $660.4 million. Source: [Wise FY26 results](https://finviz.com/news/364190/wise-group-plc-reports-full-year-2026-financial-results).
- Now: dual listing on Nasdaq (WSE) and London; reporting is moving to US GAAP and dollars.
- Where the role sits: Wise Platform, the side that banks and large companies integrate through an API. See [[Interviews/Wise - Solutions Architect/Process|Process]]: your team designs those integrations. I found no posting that lists the stack for this role.
- Headcount: I did not find a reliable number.

## Articles and news
- [Wise Group plc reports Full Year 2026 Financial Results](https://finviz.com/news/364190/wise-group-plc-reports-full-year-2026-financial-results) (Finviz/GlobeNewswire, 2026-06-25): growth and profit figures show the business context; useful to mention the scale of volume an integration has to carry.
- [Wise Group plc reports Q1 FY27 Results](https://finviz.com/news/369351/wise-group-plc-reports-q1-fy27-results) (Finviz, 2026-07-16): holdings up 31% to $41.2 billion; shows the push toward customers keeping money in Wise, not only sending it.
- [Wise Group plc reports Q2 FY27 Results](https://capital.com/en-eu/news/wise-group-plc-reports-q2-fy27-results) (Capital.com, Oct 2026): 78% of transfers instant and 49bps average price; speed and cost are the product's selling points. I could not open the page itself, so this comes from the search snippet.
- [Wise says quarterly volumes and income climb ahead of US listing](https://www.morningstar.co.uk/uk/news/AN_1776065050911477900/wise-says-quarterly-volumes-and-income-climb-ahead-of-us-listing.aspx) (Morningstar UK, date not confirmed): shows the US listing context, which brings more scrutiny on reliability and scale.

## Salary range
Typical: not found

I found no published range for a Solutions Architect at Wise, in past postings or in your process. Ask Hannah for the band before the Final step. Your [[Preferences]] note states a minimum in USD per hour for freelance only, with no monthly or annual minimum, so there is nothing to compare against yet.

## Likely questions
Technical step: architecture session on a real integration (from [[Interviews/Wise - Solutions Architect/Process|Process]]). The questions are my expectation, not confirmed by Wise.
1. Design the integration of a bank with a payments API while thinking aloud: how do you start? Hint: clarify requirements and volumes first, then draw the smallest design that works and keep talking.
2. A partner's request times out: was the transfer made? Hint: idempotency keys and safe retries; I found nothing in your notes on this, prepare an example of your own.
3. How would you keep it available when one zone fails? Hint: your [[Cloud architecture notes]] say failover has to be rehearsed, not only configured.
4. Which recovery targets would you propose, and who decides them? Hint: from [[Cloud architecture notes]], targets first, diagram second saved you two redesigns.
5. How would you explain a trade-off to a customer who is not technical? Hint: I found nothing in your notes about this.
6. How do you hand a design over to the team that will run it? Hint: I found nothing in your notes; prepare an example of your own.
7. Tell me about a hard project and what you would do differently. Hint: you usually get this one, per [[Interview questions]]; pick one of the projects from [[Portfolio]] (the descriptions are not rewritten yet).
8. How do you do code review? Hint: it is on your own question list in [[Interview questions]]; have your answer ready, since the next step is an Architecture review.

## Questions to ask
- What does a normal day on the team look like? (from [[Interview questions]])
- How do you do code review here, and how does it work for the Architecture review step? (from [[Interview questions]])
- What would the integration we discuss say about the ones the team actually runs?
- How is the hybrid arrangement organised: how many office days, and in which office?
- How do you agree on availability and recovery targets with a partner bank?

## Preparation
- [ ] Practise designing one integration aloud on a whiteboard, in 45–60 minutes
- [ ] Review the basics you will be asked to justify: idempotency, retries, queues, failover
- [ ] Prepare the two-zone example from your [[Cloud architecture notes]]
- [ ] Choose a hard-project story, and what you would do differently ([[Interview questions]])
- [ ] Finish rewriting the three project descriptions in [[Portfolio]]
- [ ] Read how Wise describes its engineering interviews (how they are run and what they look for) on wise.jobs
- [ ] Ask Hannah what to prepare (whiteboard tool, format, depth) and confirm the time, 2026-11-26 14:00
- [ ] Test your camera, audio and whiteboard tool the day before

// Interface language: English by default, Portuguese on request. Every user-visible string lives in the two dictionaries below.
// Static HTML is written in English and carries data-i18n attributes; applyStatic() swaps the text when the language is not English.

const en = {
  // header, shared
  'tagline': 'YOUR PERSONAL AI AGENT',
  'conn.ok': 'CONNECTION STABLE',
  'conn.down': 'NO SERVER',
  'nav.home': 'HOME', 'nav.interviews': 'INTERVIEWS', 'nav.opportunities': 'OPPORTUNITIES', 'nav.travel': 'TRAVEL', 'nav.routines': 'ROUTINES', 'nav.skills': 'SKILLS',
  'nav.dot': 'Something new here',
  'lang.title': 'Interface language',
  'common.cancel': 'CANCEL', 'common.create': 'CREATE', 'common.save': 'SAVE', 'common.close': 'CLOSE',
  'err.server': 'Could not reach the Aether server.',
  'months': ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'],
  'dow': ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
  'countries': ['Brazil', 'United States', 'Portugal', 'Germany', 'United Kingdom', 'Canada'],
  'country.default': 'Brazil',

  // what the agent is doing
  'step.reading': 'reading', 'step.writing': 'writing', 'step.searching_web': 'searching the web', 'step.opening': 'opening',
  'step.searching_notes': 'searching notes', 'step.using_skill': 'using skill', 'step.thinking': 'thinking', 'step.starting': 'Starting…',
  'cost.equiv': 'equivalent to {cost} of your plan usage',
  'cost.equiv.caps': 'EQUIVALENT TO {cost} OF YOUR PLAN USAGE',

  // enums
  'mode.remote': 'Remote', 'mode.hybrid': 'Hybrid', 'mode.onsite': 'On-site',
  'outcome.hired': 'HIRED', 'outcome.rejected': 'REJECTED', 'outcome.withdrawn': 'WITHDRAWN',
  'fit.high': 'high', 'fit.medium': 'medium', 'fit.low': 'low',
  'priority.high': 'HIGH', 'priority.medium': 'MEDIUM',
  'result.ok': 'ok', 'result.error': 'ERROR', 'result.nothing': 'nothing to do',
  'pstate.pending': 'PENDING', 'pstate.accepted': 'ACCEPTED', 'pstate.rejected': 'REJECTED',
  'source.web': 'web search', 'source.web search': 'web search', 'source.waiting': 'WAITING FOR A PRICE SOURCE',

  // home
  'title.home': 'Aether — your personal AI agent',
  'cal.title': 'CALENDAR', 'cal.prev': 'Previous month', 'cal.next': 'Next month', 'cal.at': '{company}: {step} at {time}', 'cal.on': '{company}: {step}',
  'imp.title': 'IMPORTANT NOTES', 'imp.empty': 'No notes with a priority or pinned.',
  'imp.props.one': '{n} PROPOSAL FROM THE AGENT →', 'imp.props.other': '{n} PROPOSALS FROM THE AGENT →',
  'proj.title': 'PROJECT PROGRESS', 'proj.empty': 'No notes with type: project.', 'proj.tasks': '{done} of {total} tasks', 'proj.notasks': 'No task boxes in the note',
  'core.title': 'KNOWLEDGE CORE', 'core.sub': 'YOUR NOTES, IN LAYERS', 'core.layers': 'LAYERS', 'core.links': 'LINKS',
  'core.axis': 'NOTE<br>LAYERS', 'core.newest': 'NEWEST<br>(TOP)', 'core.oldest': 'OLDEST<br>(BASE)',
  'core.motto': 'EVERY NOTE IS A LAYER<br>KNOWLEDGE GROWS WITH YOU',
  'core.total': 'TOTAL NOTES', 'core.updated': 'LAST UPDATE', 'core.volume': 'VOLUME',
  'sync.ok': 'SYNCED', 'sync.busy': 'SYNCING…', 'sync.down': 'NO VAULT', 'sync.failed': 'NOT SAVED',
  'skills.title': 'AETHER<br>SKILLS', 'skills.foot': 'ONE MIND<br>MANY<br>SKILLS',
  'skills.tip': 'Click lights up the notes this skill was used on; double-click opens the skill',
  'notes.title': 'NOTES', 'notes.new': '+&nbsp; NEW NOTE', 'notes.draft': 'Note title', 'notes.hint': 'Enter creates the note in the vault · Esc cancels',
  'notes.empty': 'The vault is empty. Create the first note.', 'notes.base': 'This note is in the base of the prism: it is not one of the recent layers.',
  'chat.title': 'CHAT', 'chat.new': 'NEW CONVERSATION', 'chat.new.tip': 'Starts a fresh conversation; the previous one stays in the vault',
  'chat.model.tip': 'Agent model: click to switch', 'chat.placeholder': 'Type your message…', 'chat.busy': 'The agent is replying… (Esc stops it)',
  'chat.send': 'Send', 'chat.input': 'Message',
  'chat.greet': 'I am the Aether agent. I read and write the notes in your vault and search the web. What would you like to do?',
  'chat.stopped': 'Reply stopped.', 'chat.cost': 'Model {model} · equivalent to US$ {cost} of your plan usage',
  'chat.jump.opportunities': 'OPEN IN OPPORTUNITIES →', 'chat.jump.travel': 'OPEN IN TRAVEL →',

  // proposals
  'prop.appends': 'APPENDS TO THE END OF {target} · {origin}', 'prop.reject': 'REJECT', 'prop.accept': 'ACCEPT',
  'prop.empty': 'No proposals waiting. When the agent suggests a change to one of your notes, it shows up here for you to accept or reject.',
  'prop.over.title': 'PROPOSALS FROM THE AGENT',
  'prop.over.lead': 'The agent never edits your notes on its own. Each proposal appends a passage to the end of a note; accept or reject it.',
  'prop.origin.default': 'routine',

  // interviews
  'title.interviews': 'Aether — Interviews',
  'int.title': 'PROCESSES', 'int.new': '+&nbsp; NEW PROCESS',
  'int.f.company': 'Company', 'int.f.role': 'Role', 'int.f.country': 'Country', 'int.f.currency': 'Currency', 'int.f.link': 'Link to the posting (optional)',
  'int.empty': 'No processes. Create the first one above.',
  'int.blank.title': 'NO PROCESSES YET',
  'int.blank.text': 'Every application becomes a Process, with its Steps in order and a prep Dossier put together by the agent.<br>Start with “+ New process”.',
  'int.state.done': 'ALL STEPS DONE', 'int.state.step': 'STEP {n} OF {total} · {name}',
  'int.norole': 'Role not given', 'int.norole.caps': 'ROLE NOT GIVEN',
  'near.past': 'overdue', 'near.today': 'today', 'near.tomorrow': 'tomorrow', 'near.days': 'in {n} days',
  'int.m.country': 'COUNTRY', 'int.m.currency': 'CURRENCY', 'int.m.mode': 'WORK MODE', 'int.m.link': 'POSTING LINK', 'int.m.open': 'OPEN ↗',
  'int.axis': 'PROCESS<br>STEPS',
  'int.step.tip': 'Click to make this the current step; double-click to rename', 'int.step.when': 'Date and time of this step', 'int.step.date': '+ DATE',
  'int.step.up': 'Move later', 'int.step.down': 'Move earlier', 'int.step.del': 'Remove this step',
  'int.complete': 'COMPLETE {name}', 'int.addstep': '+ NEW STEP', 'int.outcome': 'OUTCOME',
  'int.notes': 'NOTES', 'int.notes.ph': 'Names, impressions, what they asked, what was agreed…',
  'saved.busy': 'SAVING…', 'saved.ok': 'SAVED TO VAULT', 'saved.failed': 'NOT SAVED',
  'dos.title': 'DOSSIER', 'dos.updated': 'UPDATED {date}', 'dos.never': 'NOT BUILT YET',
  'dos.build': 'BUILD DOSSIER', 'dos.update': 'UPDATE', 'dos.building': 'BUILDING…',
  'dos.empty': 'The Dossier is the prep material for this process: what the company does, articles and news, the salary range with sources, likely questions for the current step and what to ask them.<br><br>The agent searches the web, cross-checks your notes and saves the result to the vault. It usually takes one to three minutes and uses part of your plan.',
  'dos.done': 'DONE · {cost}', 'dos.nofile': 'The agent finished but did not write the Dossier file.',

  // preferences
  'prefs.work.title': 'WORK PREFERENCES', 'prefs.travel.title': 'TRAVEL PREFERENCES',
  'prefs.work.help': 'Every search for opportunities starts from here. A search can carry its own adjustments, which win over these.',
  'prefs.travel.help': 'Every fare query starts with these values filled in. Change whatever you like for a single query.',
  'prefs.where': 'Saved in the note <i>Aether/Preferences</i> in your vault.',
  'pf.skills': 'Skills', 'pf.skills.hint': 'React, TypeScript, Node…',
  'pf.seniority': 'Seniority', 'pf.seniority.hint': 'junior, mid, senior…',
  'pf.kind': 'Kind of work', 'pf.kind.hint': 'freelance, employment or both',
  'pf.min_hourly': 'Minimum per hour', 'pf.min_hourly.hint': '40',
  'pf.min_monthly': 'Minimum per month', 'pf.min_monthly.hint': '12000',
  'pf.currency': 'Currency', 'pf.currency.hint': 'USD, BRL…',
  'pf.mode': 'Work mode', 'pf.mode.hint': 'remote, hybrid, on-site',
  'pf.countries': 'Countries', 'pf.countries.hint': 'Brazil, Portugal, anywhere…',
  'pf.languages': 'Languages', 'pf.languages.hint': 'Portuguese, English…',
  'pf.avoid': 'Avoid', 'pf.avoid.hint': 'what you do not want',
  'pf.origin': 'Home airport', 'pf.origin.hint': 'GRU, SSA…',
  'pf.passengers': 'Passengers', 'pf.passengers.hint': '1',
  'pf.baggage': 'Baggage', 'pf.baggage.hint': 'carry-on only or checked',
  'pf.max_stops': 'Maximum stops', 'pf.max_stops.hint': '0, 1, 2 or any',
  'pf.avoid_airlines': 'Airlines to avoid', 'pf.avoid_airlines.hint': 'airlines you do not want',

  // opportunities
  'title.opportunities': 'Aether — Opportunities',
  'opp.title': 'SEARCHES', 'opp.new': '+&nbsp; NEW SEARCH',
  'opp.f.query': 'What are you looking for? E.g.: React and TypeScript freelance work, remote, from 40 dollars an hour',
  'opp.f.name': 'Search name (optional)', 'opp.f.adjust': 'ADJUSTMENTS FOR THIS SEARCH ONLY (OPTIONAL)', 'opp.f.min': 'Minimum pay', 'opp.f.currency': 'Currency',
  'opp.f.mode': 'Work mode from preferences', 'opp.f.submit': 'CREATE AND SEARCH',
  'opp.count.one': '{n} OPPORTUNITY', 'opp.count.other': '{n} OPPORTUNITIES', 'opp.never': 'NOT RUN YET',
  'opp.new.one': '{n} NEW', 'opp.new.other': '{n} NEW',
  'opp.empty': 'No searches. Create the first one above.', 'opp.prefs': 'WORK PREFERENCES →',
  'opp.run': 'SEARCH NOW', 'opp.rerun': 'SEARCH AGAIN', 'opp.running': 'SEARCHING…',
  'opp.axis': 'OPPORTUNITIES<br>BY FIT',
  'opp.foot': '<b>Source: {source}.</b> The agent only reaches postings on public pages and cannot always open them; whatever it could not confirm is flagged. With Upwork and Gmail connected, this same screen gains those sources.',
  'opp.tag.new': 'NEW', 'opp.tag.saved': 'SAVED', 'opp.tag.process': 'NOW A PROCESS', 'opp.nopay': 'PAY NOT GIVEN',
  'opp.none.ran.title': 'NOTHING FOUND THIS TIME', 'opp.none.ran': 'The agent found no public postings that match. Try broader criteria or run it again another day.',
  'opp.none.new.title': 'THIS SEARCH HAS NOT RUN YET', 'opp.none.new': 'Click “Search now”. It usually takes one to two minutes and uses part of your plan.',
  'opp.side': 'OPPORTUNITY', 'opp.pick': 'Pick an opportunity on the prism to see the details.',
  'opp.nocompany': 'Company not given', 'opp.posted': 'posted {date}',
  'opp.lab.fit': 'Fit', 'opp.why.high': 'Matches what you are looking for.', 'opp.why.medium': 'Matches in part, or data is missing to be sure.', 'opp.why.low': 'Little of what you are looking for.',
  'opp.noreason': 'The agent did not write a reason.',
  'opp.lab.pay': 'Pay', 'opp.pay.missing': 'Not given in what the agent could read. Check the posting before you decide.',
  'opp.lab.missing': 'Still unknown', 'opp.lab.source': 'Source', 'opp.found': 'FOUND {date} · {source}',
  'opp.discard': 'DISCARD', 'opp.save': 'SAVE', 'opp.saved': 'SAVED', 'opp.open': 'OPEN POSTING ↗', 'opp.toprocess': 'TURN INTO PROCESS →', 'opp.seeprocess': 'SEE IN INTERVIEWS →',
  'opp.status': '{added} new · {total} in the list · {cost}', 'opp.status.none': 'Finished with no result.',
  'opp.blank.title': 'NO SEARCHES YET',
  'opp.blank.text': 'A Search keeps what you are looking for. The agent searches the web, compares against your preferences and returns up to 8 opportunities, best fit first.<br>Start with “+ New search”.',

  // travel
  'title.travel': 'Aether — Travel',
  'trv.title': 'TRAVEL', 'trv.track': '+&nbsp; TRACK A ROUTE',
  'trv.f.origin': 'Origin', 'trv.f.destination': 'Destination', 'trv.f.depart.tip': 'Departure (empty = any date)', 'trv.f.return.tip': 'Return',
  'trv.f.flexible': 'Or a period: March 2027, any date…', 'trv.f.cap': 'Price cap', 'trv.f.currency': 'Currency', 'trv.f.submit': 'TRACK',
  'trv.h.routes': 'TRACKED ROUTES', 'trv.h.queries': 'RECENT QUERIES',
  'trv.cap': 'cap {money}', 'trv.paused': 'PAUSED', 'trv.see': 'SEE PRICE NOW ↗', 'trv.pause': 'PAUSE', 'trv.resume': 'RESUME', 'trv.alert': 'SET UP ALERT',
  'trv.routes.empty': 'No routes. Tracking a route keeps the journey and your price cap.', 'trv.queries.empty': 'No queries yet.',
  'trv.pax': '{n} pax', 'trv.from': 'REFERENCE FROM {money}', 'trv.norefs': 'NO REFERENCES', 'trv.never': 'NOT RUN YET',
  'trv.prefs': 'TRAVEL PREFERENCES →',
  'trv.oneway': 'one way', 'trv.opendates': 'open dates', 'trv.anydate': 'any date',
  'trv.query': 'CHECK NOW', 'trv.seal': 'REFERENCE · NOT A LIVE PRICE',
  'trv.q.origin': 'ORIGIN', 'trv.q.destinations': 'DESTINATIONS (UP TO 5)', 'trv.q.depart': 'DEPART', 'trv.q.return': 'RETURN', 'trv.q.currency': 'CURRENCY',
  'trv.q.flexible': 'OR FLEXIBLE DATES', 'trv.q.flexible.ph': 'March 2027, 2 weeks', 'trv.q.passengers': 'PASSENGERS', 'trv.q.baggage': 'BAGGAGE', 'trv.q.baggage.ph': 'checked',
  'trv.q.stops': 'STOPS', 'trv.q.stops.ph': 'up to 1', 'trv.q.cap': 'CAP',
  'trv.run': 'CHECK PRICES', 'trv.running': 'CHECKING…',
  'trv.axis': 'REFERENCES<br>CHEAPEST FIRST', 'trv.under': 'UNDER YOUR CAP', 'trv.seen': 'SEEN {date}', 'trv.nodate': 'NO DATE',
  'trv.none.ran.title': 'NO REFERENCE PRICE FOUND', 'trv.none.ran': 'The agent found no published prices for this route. The Google Flights links on the right still work.',
  'trv.none.new.title': 'QUERY CREATED', 'trv.none.new': 'The Google Flights links are already on the right. Click “Check prices” for the agent to gather references.',
  'trv.none.idle.title': 'FILL IN AND CHECK', 'trv.none.idle': 'The agent gathers reference prices and the screen builds the Google Flights link with your search ready.',
  'trv.foot': '<b>No price source connected.</b> Prices come from public pages and tell you the order of magnitude. With SerpApi connected, this prism shows flight options at live prices and the screen tells you whether the price is good.',
  'trv.status.one': '{n} reference · checked at {time} · {cost}', 'trv.status.other': '{n} references · checked at {time} · {cost}', 'trv.status.none': 'Finished with no result.',
  'trv.gf': '{origin} → {destination} · LIVE PRICE ON GOOGLE FLIGHTS',
  'trv.missing.title': 'What only arrives with a price source',
  'trv.missing.1': 'Live price for each flight option, with stops, baggage and a direct link',
  'trv.missing.2': 'Whether the price is good, against the typical range and the history',
  'trv.missing.3': 'A price calendar for flexible dates',
  'trv.missing.4': 'Automatic tracking of routes, with a notice at your cap',
  'trv.missing.note': 'THE SOURCE IS SERPAPI: ONE KEY, FREE UP TO 250 QUERIES A MONTH.',
  'trv.how.title': 'HOW IT WORKS',
  'trv.how.box': '<b>Reference mode.</b> Aether has no live price source yet. A query gives you two things: the Google Flights link with your search ready, where the live price is, and reference prices read from public pages, each with its source and date.',
  'trv.how.query.title': 'Check now',
  'trv.how.query': 'Fill in the origin, one or more destinations and the dates (exact or a period). Passengers, baggage, stops and currency come from your preferences. The cap is used to flag what falls under it.',
  'trv.how.route.title': 'Track a route',
  'trv.how.route': 'Keeps the journey and the cap. Until a price source is connected, the route stays “waiting for a price source” and the real tracking is the Google Flights alert, which lands in your inbox. The step-by-step shows up when you create the route.',
  'trv.route.title': 'TRACKED ROUTE', 'trv.route.cap': 'cap of {money}',
  'trv.route.box': '<b>Waiting for a price source.</b> The route is saved with your cap, but Aether cannot see its price on its own yet. Until then, Google Flights is the one that warns you, by email.',
  'trv.route.alert': 'Turn on the Google Flights alert',
  'trv.route.s1.dates': 'Open the route with the button below, with origin, destination and dates already filled in.',
  'trv.route.s1.nodates': 'Open the route with the button below, with origin and destination already filled in.',
  'trv.route.s2': 'Check passengers, class and stops at the top of the page.',
  'trv.route.s3.dates': 'Turn on <b>Track prices</b>. For these exact dates, keep the option for the dates you searched.',
  'trv.route.s3.nodates': 'Turn on <b>Track prices</b>. Since your dates are flexible, choose <b>Any dates</b>.',
  'trv.route.s4': 'Google emails you when the price changes meaningfully. Compare it with your cap of {money}.',
  'trv.route.open': 'OPEN {origin} → {destination} ON GOOGLE FLIGHTS',
  'trv.route.note': 'THE ALERT ONLY WORKS WHILE YOU ARE SIGNED IN TO YOUR GOOGLE ACCOUNT. BUYING IS ALWAYS UP TO YOU.',
  'trv.route.auto.title': 'When Aether starts tracking on its own',
  'trv.route.auto': 'With SerpApi connected, it checks the route once a day and tells you when the price reaches your cap or drops 10% since the last notice. With Gmail connected, it reads the Google Flights alert emails and brings the news into the morning brief.',
  'trv.d.pax.one': '{n} PASSENGER', 'trv.d.pax.other': '{n} PASSENGERS', 'trv.d.baggage': 'BAGGAGE {v}', 'trv.d.stops': 'STOPS {v}', 'trv.d.ran': 'CHECKED {date}',
  'trv.d.live': 'Live price', 'trv.d.adjust': 'PASSENGERS, BAGGAGE AND STOPS ARE ADJUSTED ON THE GOOGLE PAGE.',
  'trv.d.ref': 'Selected reference', 'trv.d.notrip': 'trip type not given', 'trv.d.notlive': 'not a live price',
  'trv.d.diffcur': 'Your cap is in {a} and this price is in {b}: not compared.',
  'trv.d.under': '<b style="color:#fff">{diff} under</b> your cap of {cap}.', 'trv.d.over': '{diff} over your cap of {cap}.',
  'trv.d.when': 'Refers to: {when}.', 'trv.d.nowhen': 'The page does not say which period the price refers to.',
  'trv.d.source': 'SOURCE:', 'trv.d.seen': 'SEEN {date}', 'trv.d.noseen': 'THE PAGE GIVES NO DATE',
  'trv.d.good': 'Is the price good?', 'trv.d.good.intro': 'With no live history, what can be said comes from the range the sources publish for the route:',
  'trv.d.norange': 'Range not found.', 'trv.d.good.none': 'Impossible to say: the agent only found loose prices, with no typical range or history for this route.',
  'trv.d.track': 'Track', 'trv.d.track.btn': 'TRACK {origin} → {destination}', 'trv.d.track.cap': ' WITH A CAP OF {money}',
  'trv.d.needcap': 'Fill in the cap on the query: it decides when you get a notice.',
  'trv.link': 'link',

  // routines
  'title.routines': 'Aether — Routines',
  'rt.title': 'ROUTINES',
  'rt.searches.name': 'Opportunity searches', 'rt.searches.what': 'Runs every saved Search once a day and flags the new opportunities.',
  'rt.dossier.name': 'Dossier up to date', 'rt.dossier.what': 'Updates the Dossier of processes with a step scheduled for today or the next 2 days.',
  'rt.brief.name': 'Morning brief', 'rt.brief.what': 'Opens the day’s conversation with upcoming steps, what is stalled and what is new. It may leave up to two proposals.',
  'rt.time.tip': 'Time, every day', 'rt.running': 'RUNNING NOW…', 'rt.off': 'OFF',
  'rt.next': 'NEXT: {next}', 'rt.next.today': 'TODAY AT {time}', 'rt.next.tomorrow': 'TOMORROW AT {time}', 'rt.next.now': 'NOW', 'rt.last': ' · LAST: {date}',
  'rt.run': 'RUN NOW', 'rt.turnoff': 'TURN OFF', 'rt.turnon': 'TURN ON',
  'rt.log': 'LOG', 'rt.sub.busy': 'The agent is working on a routine right now.', 'rt.sub.idle': 'What the agent did on its own, and how much of your plan it used.',
  'rt.week.one': '7 DAYS: {n} RUN · {cost}', 'rt.week.other': '7 DAYS: {n} RUNS · {cost}',
  'rt.axis': 'RUNS<br>MOST RECENT FIRST',
  'rt.none.title': 'NO RUNS YET', 'rt.none': 'Routines run on their own at their set time. To see one now, use “Run now” on the left.',
  'rt.foot': 'The agent only runs while the computer is on. A missed routine runs once when Aether starts; whole missed days do not pile up. <b>The cost is the dollar equivalent of your Claude plan usage, not a charge.</b>',
  'rt.side.one': '{n} PROPOSAL · RUN', 'rt.side.other': '{n} PROPOSALS · RUN', 'rt.side': 'RUN',
  'rt.lab.waiting': 'Proposals waiting for you', 'rt.lab.run': 'Selected run', 'rt.lab.decided': 'Proposals already decided',
  'rt.run.meta': '{date} · {secs} SECONDS · {cost} EQUIVALENT · {result}', 'rt.nodesc': 'No description.',
  'rt.inv': 'RESULT IN THE VAULT: {note}', 'rt.open.opp': 'OPEN OPPORTUNITIES', 'rt.open.int': 'OPEN INTERVIEWS', 'rt.open.home': 'SEE IN THE HOME CHAT',
  'rt.noselect': 'No run selected.', 'rt.nodecided': 'None yet.',

  // skills
  'title.skills': 'Aether — Skills',
  'sk.title': 'SKILLS', 'sk.new': '+&nbsp; NEW SKILL', 'sk.f.name': 'Name (e.g. Studies)', 'sk.f.description': 'When to use it, in one sentence',
  'sk.nodesc': 'No description: the agent does not know when to use it.',
  'sk.uses.one': '{n} USE', 'sk.uses.other': '{n} USES', 'sk.last': ' · LAST ON {date}', 'sk.unused': 'NOT USED YET', 'sk.onhome': ' · ON THE HOME SCREEN',
  'sk.empty': 'No skills. Create the first one above.',
  'sk.l.description': 'WHEN TO USE (THE AGENT DECIDES BY THIS SENTENCE)', 'sk.l.verbs': 'THREE VERBS, FOR THE HOME SCREEN', 'sk.l.verbs.ph': 'EXPLORE, ANALYSE, SYNTHESISE',
  'sk.l.connections': 'CONNECTIONS IT MAY USE', 'sk.l.instructions': 'INSTRUCTIONS (THE AGENT READS THIS BEFORE STARTING)',
  'sk.foot': 'This text is the file <b>{file}</b> in your vault: edit it here or in Obsidian. Changes apply on the next message to the agent.',
  'sk.side': 'CONNECTIONS AND USES', 'sk.recent': 'Recent uses of {name}', 'sk.nonotes': 'No note touched in that job.',
  'sk.nouses': 'The agent has not used this skill yet. It picks it up on its own when a request in the chat matches the “when to use” sentence. The notes touched in each use light up on the home prism when you click the skill.',
  'sk.conn': 'Connections',
  'sk.conn.intro': 'A Connection links the agent to a service outside the vault. None is connected: you decide when to connect each one. Until then, skills work without them and say so when that limits the answer.',
  'sk.requires': 'REQUIRES: {what}', 'sk.usedby': ' · USED BY: {who}',
  'cstate.off': 'NOT CONNECTED', 'cstate.on': 'CONNECTED',
  'conn.google-calendar.name': 'Google Calendar', 'conn.google-calendar.for': 'Appointments on the calendar and in the morning brief.', 'conn.google-calendar.needs': 'Connect it on claude.ai.',
  'conn.gmail.name': 'Gmail', 'conn.gmail.for': 'Interview invitations and the LinkedIn and Google Flights alerts.', 'conn.gmail.needs': 'Connect it on claude.ai and turn on the alerts in each service.',
  'conn.serpapi.name': 'SerpApi', 'conn.serpapi.for': 'Live fares, typical range, history and a date calendar.', 'conn.serpapi.needs': 'One key; free up to 250 queries a month.',
  'conn.upwork.name': 'Upwork', 'conn.upwork.for': 'Freelance search with your profile, read-only.', 'conn.upwork.needs': 'One sign-in in the browser.',
  'conn.firecrawl.name': 'Firecrawl', 'conn.firecrawl.for': 'Reading pages the built-in search cannot open.', 'conn.firecrawl.needs': 'One key.',

  // phase 1 demo
  'p1.title': 'Aether — Phase 1: the prism',
  'p1.hint': '<b>I</b> image (dim · full · hidden) &nbsp; <b>click</b> selects the layer &nbsp; <b>N</b> new note = new layer',
};

const pt = {
  'tagline': 'SEU AGENTE PESSOAL DE IA',
  'conn.ok': 'CONEXÃO ESTÁVEL',
  'conn.down': 'SEM O SERVIDOR',
  'nav.home': 'INÍCIO', 'nav.interviews': 'ENTREVISTAS', 'nav.opportunities': 'OPORTUNIDADES', 'nav.travel': 'VIAGENS', 'nav.routines': 'ROTINAS', 'nav.skills': 'HABILIDADES',
  'nav.dot': 'Há novidade aqui',
  'lang.title': 'Idioma da interface',
  'common.cancel': 'CANCELAR', 'common.create': 'CRIAR', 'common.save': 'SALVAR', 'common.close': 'FECHAR',
  'err.server': 'Não consegui falar com o servidor do Aether.',
  'months': ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'],
  'dow': ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'],
  'countries': ['Brasil', 'Estados Unidos', 'Portugal', 'Alemanha', 'Reino Unido', 'Canadá'],
  'country.default': 'Brasil',

  'step.reading': 'lendo', 'step.writing': 'escrevendo', 'step.searching_web': 'pesquisando na web', 'step.opening': 'abrindo',
  'step.searching_notes': 'procurando nas notas', 'step.using_skill': 'usando a habilidade', 'step.thinking': 'pensando', 'step.starting': 'Começando…',
  'cost.equiv': 'equivalente a {cost} da cota',
  'cost.equiv.caps': 'EQUIVALENTE A {cost} DA COTA',

  'mode.remote': 'Remoto', 'mode.hybrid': 'Híbrido', 'mode.onsite': 'Presencial',
  'outcome.hired': 'CONTRATADO', 'outcome.rejected': 'RECUSADO', 'outcome.withdrawn': 'DESISTÊNCIA',
  'fit.high': 'alta', 'fit.medium': 'média', 'fit.low': 'baixa',
  'priority.high': 'ALTA', 'priority.medium': 'MÉDIA',
  'result.ok': 'ok', 'result.error': 'ERRO', 'result.nothing': 'nada a fazer',
  'pstate.pending': 'PENDENTE', 'pstate.accepted': 'ACEITA', 'pstate.rejected': 'RECUSADA',
  'source.web': 'busca na web', 'source.web search': 'busca na web', 'source.waiting': 'AGUARDANDO FONTE DE PREÇOS',

  'title.home': 'Aether — seu agente pessoal de IA',
  'cal.title': 'CALENDÁRIO', 'cal.prev': 'Mês anterior', 'cal.next': 'Próximo mês', 'cal.at': '{company}: {step} às {time}', 'cal.on': '{company}: {step}',
  'imp.title': 'NOTAS IMPORTANTES', 'imp.empty': 'Nenhuma nota com prioridade ou fixada.',
  'imp.props.one': '{n} PROPOSTA DO AGENTE →', 'imp.props.other': '{n} PROPOSTAS DO AGENTE →',
  'proj.title': 'ANDAMENTO DE PROJETOS', 'proj.empty': 'Nenhuma nota com type: project.', 'proj.tasks': '{done} de {total} tarefas', 'proj.notasks': 'Sem tarefas marcadas na nota',
  'core.title': 'CORE DE CONHECIMENTO', 'core.sub': 'SUAS NOTAS, EM CAMADAS', 'core.layers': 'CAMADAS', 'core.links': 'LIGAÇÕES',
  'core.axis': 'CAMADAS<br>DE NOTAS', 'core.newest': 'MAIS RECENTE<br>(TOPO)', 'core.oldest': 'MAIS ANTIGA<br>(BASE)',
  'core.motto': 'CADA NOTA É UMA CAMADA<br>O CONHECIMENTO EVOLUI COM VOCÊ',
  'core.total': 'TOTAL DE NOTAS', 'core.updated': 'ÚLTIMA ATUALIZAÇÃO', 'core.volume': 'VOLUME',
  'sync.ok': 'SINCRONIZADO', 'sync.busy': 'SINCRONIZANDO…', 'sync.down': 'SEM O COFRE', 'sync.failed': 'NÃO SALVOU',
  'skills.title': 'HABILIDADES<br>DO AETHER', 'skills.foot': 'UMA MENTE<br>MÚLTIPLAS<br>HABILIDADES',
  'skills.tip': 'Clique acende as notas em que esta habilidade foi usada; duplo clique abre a habilidade',
  'notes.title': 'NOTAS', 'notes.new': '+&nbsp; NOVA NOTA', 'notes.draft': 'Título da nota', 'notes.hint': 'Enter cria a nota no cofre · Esc cancela',
  'notes.empty': 'O cofre está vazio. Crie a primeira nota.', 'notes.base': 'Esta nota está na base do prisma: não é uma das camadas recentes.',
  'chat.title': 'CHAT', 'chat.new': 'NOVA CONVERSA', 'chat.new.tip': 'Começa uma conversa nova; a anterior continua guardada no cofre',
  'chat.model.tip': 'Modelo do agente: clique para trocar', 'chat.placeholder': 'Digite sua mensagem...', 'chat.busy': 'O agente está respondendo… (Esc interrompe)',
  'chat.send': 'Enviar', 'chat.input': 'Mensagem',
  'chat.greet': 'Sou o agente do Aether. Leio e escrevo nas notas do seu cofre e pesquiso na web. O que você quer fazer?',
  'chat.stopped': 'Resposta interrompida.', 'chat.cost': 'Modelo {model} · equivalente a US$ {cost} da cota da assinatura',
  'chat.jump.opportunities': 'ABRIR EM OPORTUNIDADES →', 'chat.jump.travel': 'ABRIR EM VIAGENS →',

  'prop.appends': 'ACRESCENTA AO FIM DE {target} · {origin}', 'prop.reject': 'RECUSAR', 'prop.accept': 'ACEITAR',
  'prop.empty': 'Nenhuma proposta esperando. Quando o agente sugerir uma mudança numa nota sua, ela aparece aqui para você aceitar ou recusar.',
  'prop.over.title': 'PROPOSTAS DO AGENTE',
  'prop.over.lead': 'O agente não mexe sozinho nas suas notas. Cada proposta acrescenta um trecho ao fim de uma nota; aceite ou recuse.',
  'prop.origin.default': 'rotina',

  'title.interviews': 'Aether — Entrevistas',
  'int.title': 'PROCESSOS', 'int.new': '+&nbsp; NOVO PROCESSO',
  'int.f.company': 'Empresa', 'int.f.role': 'Vaga', 'int.f.country': 'País', 'int.f.currency': 'Moeda', 'int.f.link': 'Link do anúncio (opcional)',
  'int.empty': 'Nenhum processo. Crie o primeiro acima.',
  'int.blank.title': 'NENHUM PROCESSO AINDA',
  'int.blank.text': 'Cada candidatura vira um Processo, com as Etapas em ordem e um Dossiê de preparo montado pelo agente.<br>Comece por “+ Novo processo”.',
  'int.state.done': 'ETAPAS CONCLUÍDAS', 'int.state.step': 'ETAPA {n} DE {total} · {name}',
  'int.norole': 'Vaga não informada', 'int.norole.caps': 'VAGA NÃO INFORMADA',
  'near.past': 'passou', 'near.today': 'hoje', 'near.tomorrow': 'amanhã', 'near.days': 'em {n} dias',
  'int.m.country': 'PAÍS', 'int.m.currency': 'MOEDA', 'int.m.mode': 'MODALIDADE', 'int.m.link': 'LINK DO ANÚNCIO', 'int.m.open': 'ABRIR ↗',
  'int.axis': 'ETAPAS<br>DO PROCESSO',
  'int.step.tip': 'Clique para tornar esta a etapa atual; duplo clique para renomear', 'int.step.when': 'Data e hora da etapa', 'int.step.date': '+ DATA',
  'int.step.up': 'Mover para depois', 'int.step.down': 'Mover para antes', 'int.step.del': 'Tirar esta etapa',
  'int.complete': 'CONCLUIR {name}', 'int.addstep': '+ NOVA ETAPA', 'int.outcome': 'DESFECHO',
  'int.notes': 'ANOTAÇÕES', 'int.notes.ph': 'Nomes, impressões, o que perguntaram, o que ficou combinado…',
  'saved.busy': 'SALVANDO…', 'saved.ok': 'SALVO NO COFRE', 'saved.failed': 'NÃO SALVOU',
  'dos.title': 'DOSSIÊ', 'dos.updated': 'ATUALIZADO EM {date}', 'dos.never': 'AINDA NÃO MONTADO',
  'dos.build': 'MONTAR DOSSIÊ', 'dos.update': 'ATUALIZAR', 'dos.building': 'MONTANDO…',
  'dos.empty': 'O Dossiê é o material de preparo deste processo: o que a empresa faz, artigos e notícias, faixa salarial com fonte, perguntas prováveis para a etapa atual e o que perguntar.<br><br>O agente pesquisa na web, cruza com as suas notas e grava o resultado no cofre. Costuma levar de um a três minutos e gasta cota da sua assinatura.',
  'dos.done': 'PRONTO · {cost}', 'dos.nofile': 'O agente terminou, mas não gravou o arquivo do Dossiê.',

  'prefs.work.title': 'PREFERÊNCIAS DE TRABALHO', 'prefs.travel.title': 'PREFERÊNCIAS DE VIAGEM',
  'prefs.work.help': 'Toda busca de oportunidades parte daqui. Cada busca pode ter ajustes próprios, que valem mais que estes.',
  'prefs.travel.help': 'Toda consulta de passagens nasce com estes valores preenchidos. Você muda o que quiser em cada consulta.',
  'prefs.where': 'Fica guardado na nota <i>Aether/Preferences</i> do cofre.',
  'pf.skills': 'Habilidades', 'pf.skills.hint': 'React, TypeScript, Node…',
  'pf.seniority': 'Senioridade', 'pf.seniority.hint': 'júnior, pleno, sênior…',
  'pf.kind': 'Tipo', 'pf.kind.hint': 'freelance, emprego ou os dois',
  'pf.min_hourly': 'Valor mínimo por hora', 'pf.min_hourly.hint': '40',
  'pf.min_monthly': 'Valor mínimo por mês', 'pf.min_monthly.hint': '12000',
  'pf.currency': 'Moeda', 'pf.currency.hint': 'USD, BRL…',
  'pf.mode': 'Modalidade', 'pf.mode.hint': 'remoto, híbrido, presencial',
  'pf.countries': 'Países', 'pf.countries.hint': 'Brasil, Portugal, qualquer…',
  'pf.languages': 'Idiomas', 'pf.languages.hint': 'português, inglês…',
  'pf.avoid': 'Evitar', 'pf.avoid.hint': 'o que você não quer',
  'pf.origin': 'Origem', 'pf.origin.hint': 'GRU, SSA…',
  'pf.passengers': 'Passageiros', 'pf.passengers.hint': '1',
  'pf.baggage': 'Bagagem', 'pf.baggage.hint': 'só de mão ou despachada',
  'pf.max_stops': 'Escalas máximas', 'pf.max_stops.hint': '0, 1, 2 ou qualquer',
  'pf.avoid_airlines': 'Evitar companhias', 'pf.avoid_airlines.hint': 'companhias que você não quer',

  'title.opportunities': 'Aether — Oportunidades',
  'opp.title': 'BUSCAS', 'opp.new': '+&nbsp; NOVA BUSCA',
  'opp.f.query': 'O que procurar? Ex.: freelas de React e TypeScript, remoto, a partir de 40 dólares por hora',
  'opp.f.name': 'Nome da busca (opcional)', 'opp.f.adjust': 'AJUSTES SÓ DESTA BUSCA (OPCIONAIS)', 'opp.f.min': 'Valor mínimo', 'opp.f.currency': 'Moeda',
  'opp.f.mode': 'Modalidade das preferências', 'opp.f.submit': 'CRIAR E BUSCAR',
  'opp.count.one': '{n} OPORTUNIDADE', 'opp.count.other': '{n} OPORTUNIDADES', 'opp.never': 'AINDA NÃO RODOU',
  'opp.new.one': '{n} NOVA', 'opp.new.other': '{n} NOVAS',
  'opp.empty': 'Nenhuma busca. Crie a primeira acima.', 'opp.prefs': 'PREFERÊNCIAS DE TRABALHO →',
  'opp.run': 'BUSCAR AGORA', 'opp.rerun': 'BUSCAR DE NOVO', 'opp.running': 'BUSCANDO…',
  'opp.axis': 'OPORTUNIDADES<br>POR ADERÊNCIA',
  'opp.foot': '<b>Fonte: {source}.</b> O agente só alcança anúncios em páginas públicas e nem sempre consegue abri-los; o que ele não confirmou aparece marcado. Com o Upwork e o Gmail ligados, a mesma tela ganha essas fontes.',
  'opp.tag.new': 'NOVA', 'opp.tag.saved': 'GUARDADA', 'opp.tag.process': 'VIROU PROCESSO', 'opp.nopay': 'REMUNERAÇÃO NÃO INFORMADA',
  'opp.none.ran.title': 'NADA ENCONTRADO DESTA VEZ', 'opp.none.ran': 'O agente não achou anúncios públicos que combinem. Tente critérios mais amplos ou rode de novo outro dia.',
  'opp.none.new.title': 'ESTA BUSCA AINDA NÃO RODOU', 'opp.none.new': 'Clique em “Buscar agora”. Costuma levar de um a dois minutos e gasta cota da sua assinatura.',
  'opp.side': 'OPORTUNIDADE', 'opp.pick': 'Escolha uma oportunidade no prisma para ver o detalhe.',
  'opp.nocompany': 'Empresa não informada', 'opp.posted': 'publicada em {date}',
  'opp.lab.fit': 'Aderência', 'opp.why.high': 'Combina com o que você procura.', 'opp.why.medium': 'Combina em parte, ou falta dado para ter certeza.', 'opp.why.low': 'Pouco do que você procura.',
  'opp.noreason': 'O agente não escreveu o motivo.',
  'opp.lab.pay': 'Remuneração', 'opp.pay.missing': 'Não informada no que o agente conseguiu ler. Confira no anúncio antes de decidir.',
  'opp.lab.missing': 'O que falta saber', 'opp.lab.source': 'Fonte', 'opp.found': 'ACHADA EM {date} · {source}',
  'opp.discard': 'DESCARTAR', 'opp.save': 'GUARDAR', 'opp.saved': 'GUARDADA', 'opp.open': 'ABRIR ANÚNCIO ↗', 'opp.toprocess': 'VIRAR PROCESSO →', 'opp.seeprocess': 'VER EM ENTREVISTAS →',
  'opp.status': '{added} novas · {total} na lista · {cost}', 'opp.status.none': 'Terminou sem resultado.',
  'opp.blank.title': 'NENHUMA BUSCA AINDA',
  'opp.blank.text': 'Uma Busca guarda o que você procura. O agente pesquisa na web, compara com as suas preferências e devolve até 8 oportunidades, da mais aderente para a menos.<br>Comece por “+ Nova busca”.',

  'title.travel': 'Aether — Viagens',
  'trv.title': 'VIAGENS', 'trv.track': '+&nbsp; ACOMPANHAR ROTA',
  'trv.f.origin': 'Origem', 'trv.f.destination': 'Destino', 'trv.f.depart.tip': 'Ida (vazio = qualquer data)', 'trv.f.return.tip': 'Volta',
  'trv.f.flexible': 'Ou um período: março de 2027, qualquer data…', 'trv.f.cap': 'Teto de preço', 'trv.f.currency': 'Moeda', 'trv.f.submit': 'ACOMPANHAR',
  'trv.h.routes': 'ROTAS ACOMPANHADAS', 'trv.h.queries': 'CONSULTAS RECENTES',
  'trv.cap': 'teto {money}', 'trv.paused': 'PAUSADA', 'trv.see': 'VER PREÇO AGORA ↗', 'trv.pause': 'PAUSAR', 'trv.resume': 'RETOMAR', 'trv.alert': 'LIGAR ALERTA',
  'trv.routes.empty': 'Nenhuma rota. Acompanhar uma rota guarda o trajeto e o seu teto de preço.', 'trv.queries.empty': 'Nenhuma consulta ainda.',
  'trv.pax': '{n} pax', 'trv.from': 'REFERÊNCIA A PARTIR DE {money}', 'trv.norefs': 'SEM REFERÊNCIAS', 'trv.never': 'AINDA NÃO RODOU',
  'trv.prefs': 'PREFERÊNCIAS DE VIAGEM →',
  'trv.oneway': 'só ida', 'trv.opendates': 'datas em aberto', 'trv.anydate': 'qualquer data',
  'trv.query': 'CONSULTAR AGORA', 'trv.seal': 'REFERÊNCIA · NÃO É PREÇO ATUAL',
  'trv.q.origin': 'ORIGEM', 'trv.q.destinations': 'DESTINOS (ATÉ 5)', 'trv.q.depart': 'IDA', 'trv.q.return': 'VOLTA', 'trv.q.currency': 'MOEDA',
  'trv.q.flexible': 'OU DATAS FLEXÍVEIS', 'trv.q.flexible.ph': 'março de 2027, 2 semanas', 'trv.q.passengers': 'PASSAGEIROS', 'trv.q.baggage': 'BAGAGEM', 'trv.q.baggage.ph': 'despachada',
  'trv.q.stops': 'ESCALAS', 'trv.q.stops.ph': 'até 1', 'trv.q.cap': 'TETO',
  'trv.run': 'CONSULTAR', 'trv.running': 'CONSULTANDO…',
  'trv.axis': 'REFERÊNCIAS<br>DA MAIS BARATA', 'trv.under': 'ABAIXO DO TETO', 'trv.seen': 'VISTO EM {date}', 'trv.nodate': 'SEM DATA',
  'trv.none.ran.title': 'NENHUM PREÇO DE REFERÊNCIA ENCONTRADO', 'trv.none.ran': 'O agente não achou valores publicados para esta rota. Os links do Google Flights ao lado continuam valendo.',
  'trv.none.new.title': 'CONSULTA CRIADA', 'trv.none.new': 'Os links do Google Flights já estão ao lado. Clique em “Consultar” para o agente levantar as referências.',
  'trv.none.idle.title': 'PREENCHA E CONSULTE', 'trv.none.idle': 'O agente levanta preços de referência e a tela monta o link do Google Flights com a sua busca pronta.',
  'trv.foot': '<b>Sem fonte de preços ligada.</b> Os valores vêm de páginas públicas e servem para saber a ordem de grandeza. Com a SerpApi ligada, este prisma passa a mostrar opções de voo com preço atual, e a tela diz se o preço está bom.',
  'trv.status.one': '{n} referência · consulta das {time} · {cost}', 'trv.status.other': '{n} referências · consulta das {time} · {cost}', 'trv.status.none': 'Terminou sem resultado.',
  'trv.gf': '{origin} → {destination} · PREÇO DE AGORA NO GOOGLE FLIGHTS',
  'trv.missing.title': 'O que só chega com uma fonte de preços',
  'trv.missing.1': 'Preço atual de cada opção de voo, com escalas, bagagem e link direto',
  'trv.missing.2': 'Se o preço está bom, comparado com a faixa típica e o histórico',
  'trv.missing.3': 'Calendário de preços para datas flexíveis',
  'trv.missing.4': 'Acompanhamento automático das rotas, com aviso no teto',
  'trv.missing.note': 'A FONTE É A SERPAPI: UMA CHAVE, GRÁTIS ATÉ 250 CONSULTAS POR MÊS.',
  'trv.how.title': 'COMO FUNCIONA',
  'trv.how.box': '<b>Modo de referência.</b> O Aether ainda não tem uma fonte de preços ao vivo. Uma consulta entrega duas coisas: o link do Google Flights com a sua busca pronta, onde está o preço de agora, e valores de referência lidos em páginas públicas, cada um com a fonte e a data.',
  'trv.how.query.title': 'Consultar agora',
  'trv.how.query': 'Preencha origem, um ou mais destinos e as datas (exatas ou um período). Passageiros, bagagem, escalas e moeda já vêm das suas preferências. O teto serve para marcar o que está abaixo dele.',
  'trv.how.route.title': 'Acompanhar uma rota',
  'trv.how.route': 'Guarda o trajeto e o teto. Enquanto não houver fonte de preços, a rota fica “aguardando fonte” e o acompanhamento de verdade é o alerta do próprio Google Flights, que chega no seu e-mail. O passo a passo aparece ao criar a rota.',
  'trv.route.title': 'ROTA ACOMPANHADA', 'trv.route.cap': 'teto de {money}',
  'trv.route.box': '<b>Aguardando fonte de preços.</b> A rota está guardada com o seu teto, mas o Aether ainda não consegue ver o preço dela sozinho. Até lá, quem avisa é o Google Flights, por e-mail.',
  'trv.route.alert': 'Ligar o alerta do Google Flights',
  'trv.route.s1.dates': 'Abra a rota pelo botão abaixo, já com origem, destino e datas preenchidos.',
  'trv.route.s1.nodates': 'Abra a rota pelo botão abaixo, já com origem e destino preenchidos.',
  'trv.route.s2': 'Confira passageiros, classe e escalas no topo da página.',
  'trv.route.s3.dates': 'Ative <b>Monitorar preços</b>. Para estas datas exatas, deixe a opção das datas pesquisadas.',
  'trv.route.s3.nodates': 'Ative <b>Monitorar preços</b>. Como as suas datas são flexíveis, escolha <b>Qualquer data</b>.',
  'trv.route.s4': 'O Google envia um e-mail quando o preço muda de forma relevante. Compare com o seu teto de {money}.',
  'trv.route.open': 'ABRIR {origin} → {destination} NO GOOGLE FLIGHTS',
  'trv.route.note': 'O ALERTA SÓ FUNCIONA COM VOCÊ LOGADO NA SUA CONTA GOOGLE. A COMPRA É SEMPRE SUA.',
  'trv.route.auto.title': 'Quando o Aether passa a acompanhar sozinho',
  'trv.route.auto': 'Com a SerpApi ligada, ele consulta a rota uma vez por dia e avisa quando o preço chega ao teto ou cai 10% desde o último aviso. Com o Gmail ligado, ele lê os e-mails de alerta do Google Flights e traz a novidade para o resumo da manhã.',
  'trv.d.pax.one': '{n} PASSAGEIRO', 'trv.d.pax.other': '{n} PASSAGEIROS', 'trv.d.baggage': 'BAGAGEM {v}', 'trv.d.stops': 'ESCALAS {v}', 'trv.d.ran': 'CONSULTA DE {date}',
  'trv.d.live': 'Preço de agora', 'trv.d.adjust': 'PASSAGEIROS, BAGAGEM E ESCALAS SE AJUSTAM NA PÁGINA DO GOOGLE.',
  'trv.d.ref': 'Referência selecionada', 'trv.d.notrip': 'trecho não informado', 'trv.d.notlive': 'não é preço atual',
  'trv.d.diffcur': 'Seu teto está em {a} e este valor em {b}: não comparei.',
  'trv.d.under': '<b style="color:#fff">{diff} abaixo</b> do seu teto de {cap}.', 'trv.d.over': '{diff} acima do seu teto de {cap}.',
  'trv.d.when': 'Refere-se a: {when}.', 'trv.d.nowhen': 'A página não diz a que período o valor se refere.',
  'trv.d.source': 'FONTE:', 'trv.d.seen': 'VISTO EM {date}', 'trv.d.noseen': 'A PÁGINA NÃO INFORMA A DATA',
  'trv.d.good': 'O preço parece bom?', 'trv.d.good.intro': 'Sem histórico ao vivo, o que dá para dizer vem da faixa que as fontes publicam para a rota:',
  'trv.d.norange': 'Faixa não encontrada.', 'trv.d.good.none': 'Não dá para dizer: o agente só achou valores soltos, sem faixa típica nem histórico para esta rota.',
  'trv.d.track': 'Acompanhar', 'trv.d.track.btn': 'ACOMPANHAR {origin} → {destination}', 'trv.d.track.cap': ' COM TETO DE {money}',
  'trv.d.needcap': 'Preencha o teto na consulta: é ele que decide quando avisar.',
  'trv.link': 'link',

  'title.routines': 'Aether — Rotinas',
  'rt.title': 'ROTINAS',
  'rt.searches.name': 'Buscas de oportunidades', 'rt.searches.what': 'Roda cada Busca guardada uma vez por dia e marca as oportunidades novas.',
  'rt.dossier.name': 'Dossiê em dia', 'rt.dossier.what': 'Atualiza o Dossiê dos processos que têm uma etapa marcada para hoje ou para os próximos 2 dias.',
  'rt.brief.name': 'Resumo da manhã', 'rt.brief.what': 'Abre a conversa do dia com as etapas próximas, o que está parado e as novidades. Pode sugerir até duas propostas.',
  'rt.time.tip': 'Horário de todo dia', 'rt.running': 'RODANDO AGORA…', 'rt.off': 'DESLIGADA',
  'rt.next': 'PRÓXIMA: {next}', 'rt.next.today': 'HOJE ÀS {time}', 'rt.next.tomorrow': 'AMANHÃ ÀS {time}', 'rt.next.now': 'AGORA', 'rt.last': ' · ÚLTIMA: {date}',
  'rt.run': 'RODAR AGORA', 'rt.turnoff': 'DESLIGAR', 'rt.turnon': 'LIGAR',
  'rt.log': 'REGISTRO', 'rt.sub.busy': 'O agente está trabalhando numa rotina agora.', 'rt.sub.idle': 'O que o agente fez sozinho, e quanto pesou no uso da sua assinatura.',
  'rt.week.one': '7 DIAS: {n} EXECUÇÃO · {cost}', 'rt.week.other': '7 DIAS: {n} EXECUÇÕES · {cost}',
  'rt.axis': 'EXECUÇÕES<br>DA MAIS RECENTE',
  'rt.none.title': 'NENHUMA EXECUÇÃO AINDA', 'rt.none': 'As rotinas rodam sozinhas no horário de cada uma. Para ver uma agora, use “Rodar agora” à esquerda.',
  'rt.foot': 'O agente só roda com o computador ligado. Uma rotina perdida roda uma vez quando o Aether inicia; dias inteiros perdidos não se acumulam. <b>O custo é o equivalente em dólares do uso da sua assinatura do Claude, não uma cobrança.</b>',
  'rt.side.one': '{n} PROPOSTA · EXECUÇÃO', 'rt.side.other': '{n} PROPOSTAS · EXECUÇÃO', 'rt.side': 'EXECUÇÃO',
  'rt.lab.waiting': 'Propostas esperando você', 'rt.lab.run': 'Execução selecionada', 'rt.lab.decided': 'Propostas já decididas',
  'rt.run.meta': '{date} · {secs} SEGUNDOS · {cost} EQUIVALENTES · {result}', 'rt.nodesc': 'Sem descrição.',
  'rt.inv': 'RESULTADO NO COFRE: {note}', 'rt.open.opp': 'ABRIR OPORTUNIDADES', 'rt.open.int': 'ABRIR ENTREVISTAS', 'rt.open.home': 'VER NO CHAT DO INÍCIO',
  'rt.noselect': 'Nenhuma execução selecionada.', 'rt.nodecided': 'Nenhuma ainda.',

  'title.skills': 'Aether — Habilidades',
  'sk.title': 'HABILIDADES', 'sk.new': '+&nbsp; NOVA HABILIDADE', 'sk.f.name': 'Nome (ex.: Estudos)', 'sk.f.description': 'Quando usar, em uma frase',
  'sk.nodesc': 'Sem descrição: o agente não sabe quando usar.',
  'sk.uses.one': '{n} USO', 'sk.uses.other': '{n} USOS', 'sk.last': ' · ÚLTIMO EM {date}', 'sk.unused': 'AINDA NÃO USADA', 'sk.onhome': ' · NA TELA INICIAL',
  'sk.empty': 'Nenhuma habilidade. Crie a primeira acima.',
  'sk.l.description': 'QUANDO USAR (O AGENTE DECIDE POR ESTA FRASE)', 'sk.l.verbs': 'TRÊS VERBOS, PARA A TELA INICIAL', 'sk.l.verbs.ph': 'EXPLORAR, ANALISAR, SINTETIZAR',
  'sk.l.connections': 'CONEXÕES QUE ELA PODE USAR', 'sk.l.instructions': 'INSTRUÇÕES (O AGENTE LÊ ISTO ANTES DE COMEÇAR)',
  'sk.foot': 'Este texto é o arquivo <b>{file}</b> do cofre: dá para editar aqui ou no Obsidian. As mudanças valem na próxima mensagem ao agente.',
  'sk.side': 'CONEXÕES E USOS', 'sk.recent': 'Usos recentes de {name}', 'sk.nonotes': 'Nenhuma nota tocada nesse trabalho.',
  'sk.nouses': 'O agente ainda não usou esta habilidade. Ele a usa sozinho quando um pedido no chat combina com a frase “quando usar”. As notas tocadas em cada uso acendem no prisma da tela inicial ao clicar na habilidade.',
  'sk.conn': 'Conexões',
  'sk.conn.intro': 'Uma Conexão liga o agente a um serviço de fora do cofre. Nenhuma está ligada: você decide quando ligar cada uma. Até lá, as habilidades trabalham sem elas e avisam quando isso limita a resposta.',
  'sk.requires': 'EXIGE: {what}', 'sk.usedby': ' · USADA POR: {who}',
  'cstate.off': 'NÃO LIGADA', 'cstate.on': 'LIGADA',
  'conn.google-calendar.name': 'Google Calendar', 'conn.google-calendar.for': 'Compromissos no calendário e no resumo da manhã.', 'conn.google-calendar.needs': 'Conectar em claude.ai.',
  'conn.gmail.name': 'Gmail', 'conn.gmail.for': 'Convites de entrevista e os alertas do LinkedIn e do Google Flights.', 'conn.gmail.needs': 'Conectar em claude.ai e ativar os alertas em cada serviço.',
  'conn.serpapi.name': 'SerpApi', 'conn.serpapi.for': 'Preços atuais de passagens, faixa típica, histórico e calendário de datas.', 'conn.serpapi.needs': 'Uma chave; grátis até 250 consultas por mês.',
  'conn.upwork.name': 'Upwork', 'conn.upwork.for': 'Busca de freelas com o seu perfil, só leitura.', 'conn.upwork.needs': 'Um login no navegador.',
  'conn.firecrawl.name': 'Firecrawl', 'conn.firecrawl.for': 'Ler páginas que a busca embutida não consegue abrir.', 'conn.firecrawl.needs': 'Uma chave.',

  'p1.title': 'Aether — Fase 1: o prisma',
  'p1.hint': '<b>I</b> imagem (fraca · inteira · escondida) &nbsp; <b>clique</b> seleciona a camada &nbsp; <b>N</b> nova nota = nova camada',
};

const DICTS = { en, pt };
const KEY = 'aether-lang';

async function detect() {
  try { const saved = localStorage.getItem(KEY); if (DICTS[saved]) return saved; } catch {}
  try { const r = await fetch('/api/settings'); if (r.ok) { const s = (await r.json()).lang; if (DICTS[s]) return s; } } catch {}
  return 'en';
}
export const lang = await detect();
export const locale = lang === 'pt' ? 'pt-BR' : 'en-US';
const dict = DICTS[lang];

export const has = key => key in dict || key in en;
// t('key', { n: 2 }) → the string with {n} filled in. Unknown keys come back as the key itself, so a miss is visible.
export function t(key, vars) {
  let s = dict[key] ?? en[key] ?? key;
  if (vars && typeof s === 'string') for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]);
  return s;
}
// plural: uses key.one or key.other
export const tn = (key, n, vars = {}) => t(`${key}.${n === 1 ? 'one' : 'other'}`, { n, ...vars });
// a label for a value that may or may not be a known enum (work mode, source…): the translation if there is one, else the value
export const label = (prefix, value) => (value && has(`${prefix}.${value}`) ? t(`${prefix}.${value}`) : value || '');

export async function setLang(next) {
  if (!DICTS[next] || next === lang) return;
  try { localStorage.setItem(KEY, next); } catch {}
  try { await fetch('/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: next }) }); } catch {}
  location.reload();
}

// fills every element that carries data-i18n (inner HTML), data-i18n-placeholder or data-i18n-title
export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(e => { e.innerHTML = t(e.dataset.i18n); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(e => { e.placeholder = t(e.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-title]').forEach(e => { e.title = t(e.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.i18nAria)); });
}

/* ---------------- formatting that follows the language ---------------- */
export const MONTHS = dict.months;
export const MON3 = MONTHS.map(m => m.slice(0, 3));
export const DOW = dict.dow;
export const fmtNum = n => Number(n).toLocaleString(locale);
const SIGN = { BRL: 'R$', USD: 'US$', EUR: '€', GBP: '£' };
export const money = (v, cur) => `${SIGN[cur] || cur} ${fmtNum(v)}`.trim();
// the dollar equivalent of plan usage that the server reports for each agent job
export const cost = (v, digits = 2) => 'US$ ' + Number(v || 0).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
// "1.234,5" or "1,234.5" typed by the user → a number
export const parseNum = s => {
  const str = String(s ?? '').replace(/[^\d.,]/g, '');
  if (!str) return 0;
  const lastDot = str.lastIndexOf('.'), lastComma = str.lastIndexOf(',');
  const dec = Math.max(lastDot, lastComma);
  // a separator followed by exactly three digits is a thousands separator, not a decimal one
  if (dec < 0 || /^\d{3}$/.test(str.slice(dec + 1))) return Number(str.replace(/[.,]/g, '')) || 0;
  return Number(str.slice(0, dec).replace(/[.,]/g, '') + '.' + str.slice(dec + 1)) || 0;
};

document.documentElement.lang = locale;
applyStatic();

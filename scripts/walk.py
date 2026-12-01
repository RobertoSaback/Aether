# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright"]
# ///
# Walks the single page like a person: real clicks on the menu, a question to the agent, back and forward.
# Run it against a test server (throwaway vault, AETHER_CLAUDE=tests/fake-claude.ts): it sends a real chat message.
import sys, json
from playwright.sync_api import sync_playwright
BASE, OUT = sys.argv[1], sys.argv[2]
errors, loads, out = [], [], {}
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True, args=['--hide-scrollbars', '--enable-unsafe-swiftshader'])
    page = b.new_page(viewport={'width': 1536, 'height': 864})
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('framenavigated', lambda f: loads.append(f.url) if f == page.main_frame else None)
    def ready(name): page.wait_for_function(f"document.documentElement.dataset.screen === '{name}'", timeout=15000); page.wait_for_timeout(900)
    def shot(n): page.screenshot(path=f'{OUT}/{n}.png')
    def nav(label): page.click(f'.nav a:has-text("{label}")')
    page.goto(BASE + '/', wait_until='load'); ready('home'); shot('1-home')
    page.evaluate("window.__same = Math.random()")
    out['notes'] = page.evaluate("window.aether.notes.length")
    # ask, then leave while the agent is still writing
    page.fill('#chat-input', 'What is on my reading list?'); page.press('#chat-input', 'Enter'); page.wait_for_timeout(600)
    out['busy_home'] = page.evaluate("window.aether.chat.busy")
    nav('PLANNER'); ready('planner'); shot('2-planner-busy')
    out['busy_planner'] = page.evaluate("window.aether.chat.busy")
    out['bubbles_planner'] = page.evaluate("document.querySelectorAll('#msgs .msg').length")
    nav('INTERVIEWS'); ready('interviews'); shot('3-interviews')
    out['chat_on_interviews'] = page.evaluate("!!document.querySelector('.panel.chat')")
    nav('LEARN'); ready('learn'); page.wait_for_timeout(4500); shot('4-learn')
    nav('PLANNER'); ready('planner'); shot('4-planner-done')
    out['busy_after'] = page.evaluate("window.aether.chat.busy")
    out['last'] = page.evaluate("[...document.querySelectorAll('#msgs .msg.ai')].at(-1).textContent.slice(0, 60)")
    nav('SKILLS'); ready('skills'); shot('5-skills')
    nav('HOME'); ready('home'); shot('6-home-again')
    out['home_marks'] = page.evaluate("document.querySelectorAll('#msgs mark[data-go]').length")
    out['speaking'] = page.evaluate("document.querySelector('#stage').classList.contains('speaking')")
    page.go_back(); ready('skills'); page.go_back(); ready('planner'); page.go_forward(); ready('skills')
    out['url'] = page.url
    # chat size follows the screens
    nav('PLANNER'); ready('planner'); page.click('.chat .xp >> nth=0'); page.wait_for_timeout(700); shot('7-planner-wide')
    nav('HOME'); ready('home'); shot('8-home-wide')
    out['home_wide'] = page.evaluate("document.querySelector('#stage').classList.contains('cx-w')")
    page.click('.chat .xp >> nth=0'); page.wait_for_timeout(500)
    out['same_page'] = page.evaluate("typeof window.__same")
    out['streams'] = page.evaluate("performance.getEntriesByType('resource').filter(r => r.name.endsWith('/api/events')).length")
    out['full_loads'] = page.evaluate("performance.getEntriesByType('navigation').length")
    # deep links and params
    page.goto(BASE + '/planner?routines=1', wait_until='load'); ready('planner'); shot('9-routines')
    out['sheet'] = page.evaluate("!document.querySelector('#routines').hidden"); out['url2'] = page.url
    page.goto(BASE + '/interviews#Wise', wait_until='load'); ready('interviews')
    out['cur'] = page.evaluate("window.aether.cur && window.aether.cur.id")
    b.close()
print(json.dumps(out, indent=1)); print('document loads:', len(loads)); print('\n'.join(errors[:15]) or 'no errors')

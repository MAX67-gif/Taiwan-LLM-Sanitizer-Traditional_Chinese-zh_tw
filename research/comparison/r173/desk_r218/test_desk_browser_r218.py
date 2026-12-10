#!/usr/bin/env python3
"""Local-file browser checks; content mode is explicitly separate evidence."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
HERE=Path(__file__).resolve().parent
HTML=HERE/'TW_Review_Desk_R218_20261210.html'
MODE=os.environ.get('TLS_BROWSER_MODE','file')
def main():
    assert MODE in ('file','content') and HTML.is_file()
    checks=[];errors=[];traffic=[]
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,executable_path=os.environ.get('TLS_CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage'])
        page=browser.new_page(viewport={'width':1365,'height':900})
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:traffic.append(r.url) if r.url.startswith(('http://','https://','ws://','wss://')) else None)
        if MODE=='file': page.goto(HTML.as_uri());assert page.url.startswith('file://')
        else: page.goto('about:blank');page.set_content(HTML.read_text('utf-8'))
        page.set_default_timeout(8000)
        assert 'R218' in page.title() and page.locator('#compare').is_disabled()
        page.locator('#demo').click();assert page.locator('#compare').is_disabled();checks.append('explicit local consent')
        page.locator('#consent').check();page.locator('#compare').click();page.locator('[data-kind="BASE_ONLY"]').wait_for()
        assert page.locator('[data-kind="HEAD_ONLY"]').count()==1 and page.locator('[data-kind="EXACT"]').count()==0
        assert page.locator('mark').all_text_contents()==['menu','menu'];checks.append('changed equal counts separate cards')
        page.locator('#filter').select_option('all');assert page.locator('[data-kind="EXACT"]').count()==1;checks.append('exact anchor filter')
        page.locator('#head').fill('介面 menu。\n介面 menu。');assert page.locator('.card').count()==0
        page.locator('#base').fill('介面 menu。');page.locator('#compare').click();page.locator('[data-kind="AMBIGUOUS"]').first.wait_for();assert page.locator('[data-kind="AMBIGUOUS"]').count()==3;checks.append('stale invalidation and duplicate ambiguity')
        page.locator('#head').fill('menu '*125);page.locator('#compare').click();page.locator('[data-kind="PARTIAL"]').first.wait_for();assert '涵蓋不完整' in page.locator('#status').inner_text() and page.locator('[data-kind="EXACT"]').count()==0;checks.append('partial coverage never pairs')
        page.locator('#consent').uncheck();assert page.locator('.card').count()==0 and page.locator('#compare').is_disabled();checks.append('revocation clears evidence')
        page.locator('#consent').check();page.locator('#head').fill('餐廳 menu。');page.evaluate("""() => {document.getElementById('compare').click();document.getElementById('clear').click()}""");page.wait_for_timeout(150)
        assert page.locator('.card').count()==0 and page.locator('#base').input_value()=='' and page.locator('#head').input_value()=='' and page.locator('#compare').is_disabled();checks.append('clear invalidates in-flight result')
        page.locator('#demo').click();page.locator('#base').fill('介面 menu。 <img src="https://example.invalid/test">');page.locator('#consent').check();page.locator('#compare').click();page.locator('.card').first.wait_for();assert page.locator('img').count()==0;checks.append('raw markup inert')
        for w in [320,390,768,1440]:
            page.set_viewport_size({'width':w,'height':850});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        checks.append('responsive widths')
        assert not errors and not traffic,(errors,traffic);checks.append('zero page errors or HTTP requests')
        browser.close()
    print(json.dumps({'mode':MODE,'checks':checks,'pass':len(checks),'page_errors':len(errors),'http_requests':len(traffic)},ensure_ascii=False))
if __name__=='__main__':main()

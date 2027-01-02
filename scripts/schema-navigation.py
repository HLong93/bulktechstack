"""After npm run build: pip install playwright && playwright install chromium && python scripts/schema-navigation.py"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / 'dist'
SITE = 'https://bulktechstack.com'
CSV, COMPARE, ABOUT = '/csv-tech-stack-checker/', '/compare/', '/about/'
TABS = ['/builtwith-alternative/', '/wappalyzer-alternative/', '/vs-runsonwhat/']
DIRECT = [CSV, COMPARE, *TABS, '/fr/', '/ja/', '/pt/']


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def snapshot(page, html=None):
    return page.evaluate('''html => {
      const doc = html === null ? document : new DOMParser().parseFromString(html, 'text/html');
      return {
        headings: [...doc.querySelectorAll('h1')].map(e => e.textContent),
        canonical: [...doc.querySelectorAll('link[rel=canonical]')].map(e => e.href),
        data: [...doc.querySelectorAll('script[type="application/ld+json"]:not(#foreign)')]
          .map(e => JSON.parse(e.textContent))
      };
    }''', html)


def exercise(browser, origin, width, height, touch):
    page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=touch, is_mobile=touch)
    page.set_default_timeout(5000)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin + '/') else r.abort())
    expected = {}
    failures = []
    for path in [*DIRECT, ABOUT]:
        raw = snapshot(page, (DIST / path.strip('/') / 'index.html').read_text(encoding='utf8'))
        name, = raw['headings']
        url = SITE + path
        assert raw['canonical'] == [url]
        data = raw['data']
        if path == ABOUT:
            assert data == [{'@context': 'https://schema.org', '@type': 'WebPage',
                             'name': name, 'url': url, 'description': data[0]['description'], 'inLanguage': 'en'}]
            assert data[0]['description'].strip()
        else:
            lang = path.strip('/') if path in ['/fr/', '/ja/', '/pt/'] else 'en'
            if path == CSV:
                assert data == [{
                    '@context': 'https://schema.org',
                    '@type': 'WebApplication',
                    'name': name,
                    'url': url,
                    'description': data[0]['description'],
                    'inLanguage': lang,
                    'applicationCategory': 'BusinessApplication',
                    'operatingSystem': 'Web',
                    'offers': [
                        {
                            '@type': 'Offer',
                            'name': 'Free browser batch (up to 10 unique domains)',
                            'price': '0',
                            'priceCurrency': 'USD',
                            'url': url,
                        },
                        {
                            '@type': 'Offer',
                            'name': 'CSV Pack (5 batches of up to 250 unique domains each, one-time)',
                            'price': '29',
                            'priceCurrency': 'USD',
                            'url': SITE + '/pricing/',
                        },
                    ],
                }, {
                    '@context': 'https://schema.org',
                    '@type': 'BreadcrumbList',
                    'itemListElement': [
                        {'@type': 'ListItem', 'position': 1, 'name': 'BulkTechStack', 'item': SITE + '/'},
                        {'@type': 'ListItem', 'position': 2, 'name': name, 'item': url},
                    ],
                }]
            else:
                assert data == [{'@context': 'https://schema.org', '@type': 'WebPage',
                                 'name': name, 'url': url, 'description': data[0]['description'], 'inLanguage': lang}]
            assert data[0]['description'].strip()
        expected[path] = raw
        page.goto(origin + path, wait_until='networkidle')
        assert snapshot(page) == raw, path
    print(width, 'direct 8/8, 9 scripts')

    def mark_document():
        page.evaluate('''() => {
          const tag = document.createElement('script');
          tag.id = 'foreign'; tag.type = 'application/ld+json'; tag.textContent = '{}';
          window.probe = document.head.appendChild(tag);
        }''')

    def visit(path, action=None, primary=False):
        if action:
            action()
        else:
            link = page.locator(f'a[href="{path}"]:visible').first
            link.tap() if touch else link.click()
        page.wait_for_url(origin + path)
        page.wait_for_function('name => document.querySelector("h1")?.textContent === name', arg=expected[path]['headings'][0])
        page.wait_for_function('url => document.querySelector("link[rel=canonical]")?.href === url', arg=SITE + path)
        assert page.evaluate('window.probe?.isConnected && window.probe.textContent === "{}"'), 'reload or foreign schema changed'
        actual = snapshot(page)
        if actual != expected[path]:
            failures.append(primary)
            print(width, path, 'unexpected schema:', [(d['@type'], d.get('url')) for d in actual['data']])

    page.goto(origin + COMPARE, wait_until='networkidle')
    mark_document()
    visit(CSV, primary=True)
    page.reload(wait_until='networkidle')
    assert snapshot(page) == expected[CSV]
    mark_document()
    visit(COMPARE, primary=True)
    for tab in TABS:
        page.goto(origin + COMPARE, wait_until='networkidle')
        mark_document()
        visit(tab, primary=True)
    visit(COMPARE, page.go_back)
    visit(TABS[-1], page.go_forward)
    visit(ABOUT)
    visit(TABS[-1], page.go_back)
    page.close()
    print(width, f'mismatches {sum(failures)}/5, history/about {failures.count(False)}/4')
    return len(failures)


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(DIST))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch()
        origin = f'http://127.0.0.1:{server.server_port}'
        errors = sum(exercise(browser, origin, *device) for device in [(1440, 900, False), (390, 844, True)])
        browser.close()
        server.shutdown()
        assert not errors, f'{errors} schema mismatches'

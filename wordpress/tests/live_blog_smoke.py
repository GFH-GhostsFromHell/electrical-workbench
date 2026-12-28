#!/usr/bin/env python3
"""Read-only, credential-free checks of the deployed blog and its app redirect.

No redirects are followed, no cookies are sent, and no requests mutate content.
Run only against the fixed production addresses. A deliberately closed blog
will fail the public checks; that is not authorization to reopen it.
"""
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.parse import urljoin

APP = 'https://electricalworkbench.ca'
BLOG = 'https://blog.electricalworkbench.ca'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(url):
    opener = build_opener(NoRedirect())  # Standard TLS verification; no cookie jar.
    req = Request(url, headers={'User-Agent': 'ElectricalWorkbench-Blog-Smoke/1.0', 'Accept': 'text/html, application/json'})
    try:
        response = opener.open(req, timeout=15)
    except HTTPError as exc:
        response = exc
    with response:
        return response.code, {k.lower(): v for k, v in response.headers.items()}, response.read(262144)


def check(fetcher=fetch):
    failures = []

    def probe(label, url, verify):
        try:
            status, headers, body = fetcher(url)
            if not verify(status, headers, body):
                failures.append(f'{label}: unexpected HTTP {status} or response contract')
            else:
                print(f'PASS {label} (HTTP {status})')
        except (OSError, URLError, ValueError) as error:
            failures.append(f'{label}: {type(error).__name__}; connection or TLS failure')

    def redirect_to(expected):
        return lambda s, h, b: s == 302 and h.get('location') == expected and 'no-store' in h.get('cache-control', '').lower()

    def gate_for(url):
        return lambda s, h, b: s == 302 and urljoin(url, h.get('location', '')) == BLOG + '/ewb-gate/'

    probe('Exact app blog redirect', APP + '/blog', redirect_to(BLOG + '/'))
    probe('Blog subpath and query preserved', APP + '/blog/technical-documents/?s=conduit%20test', redirect_to(BLOG + '/technical-documents/?s=conduit%20test'))
    probe('Public homepage and security headers', BLOG + '/', lambda s, h, b: s == 200 and b'electrical workbench' in b.lower() and b'httpd_password' not in b and 'max-age=' in h.get('strict-transport-security', '').lower() and h.get('x-content-type-options', '').lower() == 'nosniff')
    probe('Database readiness', BLOG + '/healthz', lambda s, h, b: s == 200)
    for path in ('/wp-admin/', '/wp-login.php'):
        url = BLOG + path
        probe('Protected ' + path, url, gate_for(url))
    probe('Maintenance form', BLOG + '/ewb-gate/', lambda s, h, b: s == 200 and b'httpd_password' in b and b'/ewb-gate/login' in b and b'noindex' in b.lower())
    probe('XML-RPC denied', BLOG + '/xmlrpc.php', lambda s, h, b: s == 403)
    probe('Executable upload path denied', BLOG + '/wp-content/uploads/ewb-smoke-nonexistent.php', lambda s, h, b: s == 403)
    for failure in failures:
        print('FAIL ' + failure)
    return failures


if __name__ == '__main__':
    raise SystemExit(bool(check()))

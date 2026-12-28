import contextlib
import io
import unittest
from live_blog_smoke import APP, BLOG, check


class LiveSmokeContractTest(unittest.TestCase):
    def setUp(self):
        self.responses = {
            APP + '/blog': (302, {'location': BLOG + '/', 'cache-control': 'no-store'}, b''),
            APP + '/blog/technical-documents/?s=conduit%20test': (302, {'location': BLOG + '/technical-documents/?s=conduit%20test', 'cache-control': 'no-store'}, b''),
            BLOG + '/': (200, {'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff'}, b'Electrical Workbench'),
            BLOG + '/healthz': (200, {}, b'OK'),
            BLOG + '/wp-admin/': (302, {'location': '/ewb-gate/'}, b''),
            BLOG + '/wp-login.php': (302, {'location': BLOG + '/ewb-gate/'}, b''),
            BLOG + '/ewb-gate/': (200, {}, b'noindex httpd_password /ewb-gate/login'),
            BLOG + '/xmlrpc.php': (403, {}, b''),
            BLOG + '/wp-content/uploads/ewb-smoke-nonexistent.php': (403, {}, b''),
        }

    def run_checks(self):
        with contextlib.redirect_stdout(io.StringIO()):
            return check(self.responses.__getitem__)

    def test_success(self):
        self.assertEqual(self.run_checks(), [])

    def test_wrong_redirect_or_missing_gate(self):
        self.responses[APP + '/blog'] = (302, {'location': 'https://example.invalid/', 'cache-control': 'no-store'}, b'')
        self.responses[BLOG + '/wp-login.php'] = (200, {}, b'WordPress login')
        self.assertEqual(len(self.run_checks()), 2)

    def test_public_gate_and_missing_security_header(self):
        self.responses[BLOG + '/'] = (200, {}, b'Electrical Workbench httpd_password')
        self.assertEqual(len(self.run_checks()), 1)

    def test_executable_upload_denial_must_be_explicit(self):
        self.responses[BLOG + '/wp-content/uploads/ewb-smoke-nonexistent.php'] = (404, {}, b'')
        self.assertEqual(len(self.run_checks()), 1)

    def test_transport_error_is_failure(self):
        def offline(url):
            raise OSError('fixture unavailable')
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(len(check(offline)), 9)


if __name__ == '__main__':
    unittest.main()

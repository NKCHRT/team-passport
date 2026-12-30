import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError

import refresh


URL = "https://example.test/teams/"
TEAM_URL = URL + "example/"
GROUP_HTML = b'<a class="teamList__title" href="example/">Test Team</a>'
TEAM_HTML = b'<div class="playerCard__item"><span class="playerCard__name">Test Player</span><span class="playerCard__bday">01.01.2000</span></div>'


class PageTest(unittest.TestCase):
    @patch("refresh.time.sleep")
    @patch("refresh.urlopen")
    def test_retries_timeout_and_connection_error(self, urlopen, sleep):
        urlopen.side_effect = [TimeoutError("read timed out"), URLError("connect timed out"), io.BytesIO(GROUP_HTML)]
        self.assertEqual(refresh.page(URL).select_one("a").text, "Test Team")
        self.assertEqual(urlopen.call_count, 3)
        self.assertTrue(all(call.kwargs["timeout"] == 45 for call in urlopen.call_args_list))
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [5, 10])

    @patch("refresh.time.sleep")
    @patch("refresh.urlopen")
    def test_retry_after(self, urlopen, sleep):
        urlopen.side_effect = [HTTPError(URL, 503, "Unavailable", {"Retry-After": "15"}, None), io.BytesIO(GROUP_HTML)]
        refresh.page(URL)
        sleep.assert_called_once_with(15)

    @patch("refresh.time.sleep")
    @patch("refresh.urlopen")
    def test_non_retryable_http_error(self, urlopen, sleep):
        urlopen.side_effect = HTTPError(URL, 404, "Not Found", {}, None)
        with self.assertRaisesRegex(RuntimeError, "404"):
            refresh.page(URL)
        urlopen.assert_called_once()
        sleep.assert_not_called()

    @patch("refresh.time.sleep")
    @patch("refresh.urlopen")
    def test_long_retry_after_stops_without_hammering(self, urlopen, sleep):
        urlopen.side_effect = HTTPError(URL, 429, "Too Many Requests", {"Retry-After": "300"}, None)
        with self.assertRaisesRegex(RuntimeError, "429"):
            refresh.page(URL)
        urlopen.assert_called_once()
        sleep.assert_not_called()

    @patch("refresh.time.sleep")
    @patch("refresh.urlopen")
    def test_exhausted_timeout_reports_url(self, urlopen, sleep):
        urlopen.side_effect = TimeoutError("read timed out")
        with self.assertRaisesRegex(RuntimeError, "example.test/teams/ after 4 attempt"):
            refresh.page(URL)
        self.assertEqual(urlopen.call_count, 4)
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [5, 10, 20])


class RefreshTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        old = {
            "season": "test-season",
            "teams": [{"source": TEAM_URL, "gender": "men", "genderLabel": "Men",
                       "group": 1, "groupLabel": "Group 1", "groupShort": "1",
                       "competition": "Test"}],
            "players": [{"name": "Previous Fixture"}],
        }
        self.old_json = json.dumps(old).encode()
        self.old_js = b"window.PLAYERS_DATA = {};"
        (self.root / "players.json").write_bytes(self.old_json)
        (self.root / "players.js").write_bytes(self.old_js)

    def verify_unchanged(self):
        self.assertEqual((self.root / "players.json").read_bytes(), self.old_json)
        self.assertEqual((self.root / "players.js").read_bytes(), self.old_js)

    def test_successful_refresh_after_transient_team_timeout(self):
        team_attempts = 0

        def fake_open(request, **kwargs):
            nonlocal team_attempts
            if request.full_url == TEAM_URL:
                team_attempts += 1
                if team_attempts == 1:
                    raise TimeoutError("temporary")
                return io.BytesIO(TEAM_HTML)
            self.assertEqual(request.full_url, URL)
            return io.BytesIO(GROUP_HTML)

        with patch.object(refresh, "ROOT", self.root), patch("refresh.urlopen", side_effect=fake_open), patch("refresh.time.sleep"):
            refresh.main()
        payload = json.loads((self.root / "players.json").read_text())
        self.assertEqual(payload["stats"]["people"], 1)
        self.assertEqual(payload["players"][0]["name"], "Test Player")
        js = (self.root / "players.js").read_text()
        self.assertEqual(json.loads(js.removeprefix("window.PLAYERS_DATA = ").rstrip(";\n")), payload)
        self.assertEqual(team_attempts, 2)

    def test_group_failure_preserves_both_files(self):
        with patch.object(refresh, "ROOT", self.root), patch("refresh.urlopen", side_effect=TimeoutError("unavailable")), patch("refresh.time.sleep"):
            with self.assertRaises(RuntimeError):
                refresh.main()
        self.verify_unchanged()

    def test_team_failure_preserves_both_files(self):
        def fake_open(request, **kwargs):
            if request.full_url == URL:
                return io.BytesIO(GROUP_HTML)
            raise URLError("unavailable")
        with patch.object(refresh, "ROOT", self.root), patch("refresh.urlopen", side_effect=fake_open), patch("refresh.time.sleep"):
            with self.assertRaises(RuntimeError):
                refresh.main()
        self.verify_unchanged()


if __name__ == "__main__":
    unittest.main()

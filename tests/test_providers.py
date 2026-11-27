"""Offline tests: no internet needed (all HTTP calls are mocked).
Run:  python -m unittest tests.test_providers -v
"""
import os, sys, unittest
from unittest.mock import patch, MagicMock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app
from app.services import cache
from config import SOCIALS


def resp(json_data=None, content=b"", status=200):
    r = MagicMock()
    r.status_code = status
    r.json.return_value = json_data
    r.content = content
    r.raise_for_status.return_value = None
    return r


FEED = b"""<?xml version="1.0"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <entry><yt:videoId>AAA111</yt:videoId><title>Stream 1</title><published>2026-09-19T20:00:00+00:00</published>
  <media:group><media:thumbnail url="https://i.ytimg.com/vi/AAA111/hqdefault.jpg"/></media:group></entry>
 <entry><yt:videoId>BBB222</yt:videoId><title>Stream 2</title><published>2026-09-18T20:00:00+00:00</published>
  <media:group><media:thumbnail url="https://i.ytimg.com/vi/BBB222/hqdefault.jpg"/></media:group></entry>
</feed>"""


class ProviderTests(unittest.TestCase):
    def setUp(self):
        cache._cache.clear()
        self.app = create_app()
        self.app.config.update(
            KICK_CLIENT_ID="id", KICK_CLIENT_SECRET="secret",
            YOUTUBE_API_KEY="key",
            TWITCH_CLIENT_ID="", TWITCH_CLIENT_SECRET="",
        )
        self.ctx = self.app.app_context()
        self.ctx.push()

    def tearDown(self):
        self.ctx.pop()

    # ---- Kick ----
    @patch("app.services.kick.requests")
    def test_kick_live(self, req):
        req.post.return_value = resp({"access_token": "tok", "expires_in": 3600})
        req.get.return_value = resp({"data": [{
            "slug": "butterflygirl", "stream_title": "Horror night",
            "category": {"name": "Just Chatting"},
            "stream": {"is_live": True, "viewer_count": 42, "start_time": "2026-09-20T18:00:00Z"},
        }]})
        from app.services.kick import check_live
        r = check_live()
        self.assertTrue(r["is_live"])
        self.assertEqual(r["viewer_count"], 42)
        self.assertEqual(r["url"], "https://kick.com/ButterflyGirl")

    @patch("app.services.kick.requests")
    def test_kick_offline(self, req):
        req.post.return_value = resp({"access_token": "tok"})
        req.get.return_value = resp({"data": [{"slug": "butterflygirl", "stream": {"is_live": False}}]})
        from app.services.kick import check_live
        self.assertFalse(check_live()["is_live"])

    def test_kick_without_keys_is_not_tracked(self):
        self.app.config.update(KICK_CLIENT_ID="", KICK_CLIENT_SECRET="")
        from app.services.kick import check_live
        r = check_live()
        self.assertFalse(r["configured"])
        self.assertFalse(r["is_live"])

    # ---- Twitch without keys (DecAPI fallback) ----
    @patch("app.services.twitch.requests")
    def test_twitch_keyless_live_with_title_and_viewers(self, req):
        answers = {
            "uptime": "1 hour, 3 minutes",
            "title": "Horror night with chat!",
            "game": "Just Chatting",
            "viewercount": "1,234",
        }
        def fake_get(url, **kw):
            return MagicMock(text=answers[url.rsplit("/", 1)[1]], raise_for_status=lambda: None)
        req.get.side_effect = fake_get
        from app.services.twitch import check_live
        r = check_live()
        self.assertTrue(r["is_live"])
        self.assertEqual(r["title"], "Horror night with chat!")
        self.assertEqual(r["category"], "Just Chatting")
        self.assertEqual(r["viewer_count"], 1234)

    @patch("app.services.twitch.requests")
    def test_twitch_keyless_extra_details_failing_still_live(self, req):
        def fake_get(url, **kw):
            if url.endswith("/uptime"):
                return MagicMock(text="5 minutes", raise_for_status=lambda: None)
            raise RuntimeError("extra endpoint down")
        req.get.side_effect = fake_get
        from app.services.twitch import check_live
        r = check_live()
        self.assertTrue(r["is_live"])
        self.assertIsNone(r["title"])
        self.assertIsNone(r["viewer_count"])

    @patch("app.services.twitch.requests")
    def test_twitch_keyless_offline(self, req):
        req.get.return_value = MagicMock(text="__bg_offline__", raise_for_status=lambda: None)
        from app.services.twitch import check_live
        r = check_live()
        self.assertFalse(r["is_live"])
        self.assertNotIn("error", r)

    @patch("app.services.twitch.requests")
    def test_twitch_keyless_unexpected_answer_is_unknown_not_offline(self, req):
        req.get.return_value = MagicMock(text="User not found", raise_for_status=lambda: None)
        from app.services.twitch import check_live
        r = check_live()
        self.assertFalse(r["is_live"])
        self.assertIn("error", r)

    def test_twitch_keyless_can_be_disabled(self):
        self.app.config.update(TWITCH_KEYLESS_FALLBACK=False)
        from app.services.twitch import check_live
        self.assertFalse(check_live()["configured"])

    # ---- YouTube ----
    @patch("app.services.youtube.requests")
    def test_youtube_live(self, req):
        req.get.side_effect = [
            resp(content=FEED),
            resp({"items": [
                {"id": "AAA111", "snippet": {"title": "Old", "liveBroadcastContent": "none"}},
                {"id": "BBB222", "snippet": {"title": "LIVE!", "liveBroadcastContent": "live"},
                 "liveStreamingDetails": {"concurrentViewers": "17", "actualStartTime": "2026-09-20T18:00:00Z"}},
            ]}),
        ]
        from app.services.youtube import check_live
        r = check_live()
        self.assertTrue(r["is_live"])
        self.assertEqual(r["url"], "https://www.youtube.com/watch?v=BBB222")
        self.assertEqual(r["viewer_count"], 17)

    @patch("app.services.youtube.requests")
    def test_youtube_offline(self, req):
        req.get.side_effect = [
            resp(content=FEED),
            resp({"items": [{"id": "AAA111", "snippet": {"liveBroadcastContent": "none"}}]}),
        ]
        from app.services.youtube import check_live
        self.assertFalse(check_live()["is_live"])


    @patch("app.services.youtube.requests")
    def test_youtube_api_error_does_not_expose_api_key(self, req):
        self.app.config.update(YOUTUBE_API_KEY="secret-youtube-key")
        req.get.side_effect = [resp(content=FEED), RuntimeError("request failed: https://googleapis.com/videos?key=secret-youtube-key")]
        from app.services.youtube import check_live
        result = check_live()
        self.assertEqual(result.get("error"), "provider_unavailable")
        self.assertNotIn("secret-youtube-key", repr(result))

    @patch("app.services.youtube.requests")
    def test_recent_vods_from_rss_no_key(self, req):
        self.app.config.update(YOUTUBE_API_KEY="")
        req.get.return_value = resp(content=FEED)
        from app.services.youtube import recent_vods
        vods = recent_vods(3)
        self.assertEqual(len(vods), 2)
        self.assertEqual(vods[0]["url"], "https://www.youtube.com/watch?v=AAA111")
        self.assertEqual(vods[0]["date"], "2026-09-19")

    # ---- Aggregate: one broken provider must not break the rest ----
    @patch("app.services.live.twitch_live", side_effect=RuntimeError("boom"))
    def test_one_provider_failing_is_isolated(self, failing_twitch):
        import app.services.live as live
        original_providers = live.PROVIDERS
        try:
            live.PROVIDERS = [
                ("twitch", failing_twitch),
                *original_providers[1:],
            ]
            data = live._collect_live()
        finally:
            live.PROVIDERS = original_providers
        names = [p["name"] for p in data["platforms"]]
        self.assertEqual(names, ["twitch", "kick", "youtube", "tiktok"])
        self.assertEqual(data["platforms"][0]["error"], "provider_unavailable")


class SocialLinkTests(unittest.TestCase):
    def test_all_cards_have_real_links(self):
        app = create_app()
        html = app.test_client().get("/").get_data(as_text=True)
        self.assertNotIn("is-pending", html)
        response = app.test_client().get("/")
        csp = response.headers.get("Content-Security-Policy", "")
        self.assertIn("https://www.instagram.com", csp)
        self.assertIn("https://www.tiktok.com", csp)
        self.assertIn("https://www.youtube-nocookie.com", csp)
        private_upload = app.test_client().get("/static/uploads/museum/unpublished.png")
        self.assertEqual(private_upload.status_code, 404)
        for url in SOCIALS.values():
            if url != "#":
                self.assertIn(f'href="{url}"', html)


if __name__ == "__main__":
    unittest.main()

"""Check that the standalone explorer has its template, assets and data."""
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from app import app


class LocalAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in {"src", "href", "poster"} and value:
                url = urlsplit(urljoin("/orbitsense.html", value))
                if not url.scheme and not url.netloc and url.path.startswith("/static/"):
                    self.paths.add(url.path)


class ExplorerTests(unittest.TestCase):
    def setUp(self):
        app.config.update(TESTING=True)
        self.client = app.test_client()
        root = Path(app.root_path)
        self.assertTrue((root / "templates/orbitsense.html").is_file(),
                        "Copy orbitsense.html into templates/")
        self.assertTrue((root / "static/orbitsense/app.js").is_file(),
                        "Copy the orbitsense folder into static/")

    def test_routes(self):
        for path in ("/", "/orbitsense.html", "/orbitsense.html?target=jezero"):
            with self.subTest(path=path), self.client.get(path) as response:
                self.assertEqual(response.status_code, 200)
                self.assertIn(b"/static/orbitsense/app.js", response.data)

    def test_linked_assets(self):
        assets = LocalAssets()
        with self.client.get("/orbitsense.html") as response:
            assets.feed(response.get_data(as_text=True))
        self.assertTrue(assets.paths)
        for path in sorted(assets.paths):
            with self.subTest(path=path), self.client.get(path) as response:
                self.assertEqual(response.status_code, 200)

    def test_data(self):
        for name in ("features", "evaluation", "sources"):
            with self.subTest(name=name), self.client.get(
                f"/static/orbitsense/data/{name}.json"
            ) as response:
                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.get_json())


if __name__ == "__main__":
    unittest.main()

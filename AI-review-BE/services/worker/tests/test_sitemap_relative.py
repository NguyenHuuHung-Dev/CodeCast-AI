import asyncio

from worker.m1.config import CrawlSettings
from worker.m1.crawl.discover import fetch_sitemap_urls
from worker.m1.crawl.http import HttpResponse
from worker.m1.crawl.throttle import Throttle


def test_relative_sitemap_and_child_locations_are_resolved():
    class FakeHttp:
        def __init__(self):
            self.requested = []

        async def get(self, url):
            self.requested.append(url)
            if url == "https://www.amway.com.vn/sitemap.xml":
                return HttpResponse(
                    200,
                    b"<sitemapindex><sitemap><loc>maps/pages.xml</loc></sitemap></sitemapindex>",
                )
            if url == "https://www.amway.com.vn/maps/pages.xml":
                return HttpResponse(200, b"<urlset><url><loc>/vn/product</loc></url></urlset>")
            raise AssertionError(url)

    http = FakeHttp()
    result = asyncio.run(
        fetch_sitemap_urls(
            ["/sitemap.xml"], "https://www.amway.com.vn/vn/", Throttle(0), http, CrawlSettings()
        )
    )
    assert http.requested == [
        "https://www.amway.com.vn/sitemap.xml",
        "https://www.amway.com.vn/maps/pages.xml",
    ]
    assert result == ["https://www.amway.com.vn/vn/product"]

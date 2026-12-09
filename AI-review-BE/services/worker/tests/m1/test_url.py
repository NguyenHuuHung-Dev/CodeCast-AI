import io
import socket
import urllib.request
from http.client import HTTPMessage

import pytest

from worker.m1.crawl.http import UrllibHttpClient, _SafeRedirectHandler
from worker.m1.url import (
    InvalidUrlError,
    normalize_page_url,
    normalize_product_url,
    validate_public_url,
)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("https://example.com", "https://example.com"),
        ("https://example.com/", "https://example.com"),  # bỏ / cuối ở URL gốc
        ("  https://example.com/  ", "https://example.com"),  # cắt khoảng trắng hai đầu
        ("HTTPS://EXAMPLE.COM", "https://example.com"),  # hạ chữ thường scheme + host
        ("http://example.com", "https://example.com"),  # http đổi thành https
        ("http://example.com:80/pricing", "https://example.com/pricing"),  # port mặc định của http
        ("https://example.com:443/", "https://example.com"),
        ("https://example.com:8443/app", "https://example.com:8443/app"),  # port khác giữ
        ("https://www.example.com/", "https://www.example.com"),  # giữ www.
        # Giữ path và chữ hoa/thường của path (product theo path, qa-log #10)
        ("https://github.com/features/Copilot/", "https://github.com/features/Copilot"),
        ("https://www.notion.com/product/AI", "https://www.notion.com/product/AI"),
        ("https://example.com/a#section", "https://example.com/a"),  # bỏ fragment
        # Bỏ tham số theo dõi, giữ query khác và sắp theo tên
        ("https://example.com/?utm_source=x&utm_medium=y", "https://example.com"),
        ("https://example.com/p?ref=abc&fbclid=1&gclid=2&UTM_Campaign=z", "https://example.com/p"),
        ("https://example.com/p?b=2&utm_source=x&a=1", "https://example.com/p?a=1&b=2"),
        ("https://example.com/p?id=7", "https://example.com/p?id=7"),
        # IDN sang punycode
        ("https://bücher.de/", "https://xn--bcher-kva.de"),
        ("https://[2606:4700:4700::1111]:8080/x", "https://[2606:4700:4700::1111]:8080/x"),
    ],
)
def test_normalize_product_url(raw: str, expected: str) -> None:
    assert normalize_product_url(raw) == expected


def test_hai_url_khac_dang_cung_mot_product() -> None:
    a = normalize_product_url("HTTP://Example.com:80/Pricing/?utm_source=ads#top")
    b = normalize_product_url("https://example.com/Pricing")
    assert a == b


def test_khac_path_la_hai_product_khac_nhau() -> None:
    assert normalize_product_url("https://github.com/features/copilot") != normalize_product_url(
        "https://github.com/features/actions"
    )


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "   ",
        "example.com",  # thiếu scheme
        "ftp://example.com",
        "javascript:alert(1)",
        "mailto:a@example.com",
        "https://",
        "https:///path",
        "https://user:pass@example.com",
        "https://user@example.com",
        "https://exa mple.com",
        "https://example.com:notaport",
        "https://example.com:99999",
        # SSRF: IP nội bộ, loopback, cloud metadata, host nội bộ
        "http://127.0.0.1:8000/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://192.168.1.1/admin",
        "http://10.0.0.1/",
        "http://172.16.0.1/",
        "http://0.0.0.0/",
        "http://localhost:3000/",
        "http://foo.local/",
        "http://metadata.google.internal/",
        "http://[::1]:8000/",
        "http://[::ffff:127.0.0.1]/",
        "https://[2001:db8::1]:8080/x",
        "http://127.1/",
        "http://2130706433/",
        "http://intranet/",
    ],
)
def test_url_khong_hop_le(raw: str) -> None:
    with pytest.raises(InvalidUrlError):
        normalize_product_url(raw)


def test_validate_public_url_dns_and_http_redirect(monkeypatch: pytest.MonkeyPatch) -> None:
    def _fake_addrinfo_private(*_args: object, **_kwargs: object) -> list[tuple[object, ...]]:
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 0))]

    monkeypatch.setattr(socket, "getaddrinfo", _fake_addrinfo_private)
    with pytest.raises(InvalidUrlError, match="phân giải"):
        validate_public_url("https://rebind.example.com/app", resolve_dns=True)

    resp = UrllibHttpClient("ua", 1.0)._get_sync("https://rebind.example.com/app")
    assert resp.status is None and "InvalidUrlError" in resp.error

    def _fake_addrinfo_public(*_args: object, **_kwargs: object) -> list[tuple[object, ...]]:
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))]

    monkeypatch.setattr(socket, "getaddrinfo", _fake_addrinfo_public)
    validate_public_url("https://example.com/app", resolve_dns=True)

    handler = _SafeRedirectHandler()
    req = urllib.request.Request("https://example.com")
    with pytest.raises(InvalidUrlError):
        handler.redirect_request(
            req,
            io.BytesIO(b""),
            302,
            "Found",
            HTTPMessage(),
            "http://169.254.169.254/latest/meta-data/",
        )


def test_normalize_page_url_bo_query_va_slash_cuoi() -> None:
    assert normalize_page_url("HTTPS://Example.com/Pricing/?a=1#x") == "https://example.com/Pricing"
    assert normalize_page_url("https://example.com") == "https://example.com/"
    assert normalize_page_url("https://example.com/") == "https://example.com/"

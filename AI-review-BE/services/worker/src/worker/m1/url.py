"""Chuẩn hoá URL cho M1.

- `normalize_product_url`: khoá duy nhất của `products.website_url` (T1, ERD gate 2).
- `normalize_page_url`: định danh trang trong một lần crawl (bỏ hết query).
"""

from __future__ import annotations

import ipaddress
import re
import socket
from urllib.parse import unquote_plus, urlsplit, urlunsplit

# Tham số theo dõi, bỏ khi chuẩn hoá URL product.
TRACKING_PARAMS = frozenset({"ref", "fbclid", "gclid"})
TRACKING_PREFIXES = ("utm_",)
DEFAULT_PORTS = {"http": 80, "https": 443}
_BLOCKED_HOSTS = frozenset(
    {
        "localhost",
        "localhost.localdomain",
        "metadata",
        "metadata.google.internal",
        "ip6-localhost",
        "ip6-loopback",
    }
)
_BLOCKED_HOST_SUFFIXES = (".localhost", ".local", ".internal", ".arpa")
_IPV4_SHORTHAND_RE = re.compile(r"^[0-9a-fxX.]+$")


class InvalidUrlError(ValueError):
    """URL sai dạng. `str(e)` là lý do ngắn, API trả về theo trường (AC của #41)."""


def _is_blocked_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        return _is_blocked_ip(ip.ipv4_mapped)
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    )


def _parse_ip_literal(host: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    try:
        return ipaddress.ip_address(host)
    except ValueError:
        pass
    if _IPV4_SHORTHAND_RE.fullmatch(host):
        try:
            return ipaddress.IPv4Address(socket.inet_aton(host))
        except OSError:
            return None
    return None


def validate_public_host(host: str, *, resolve_dns: bool = False) -> None:
    """Chặn host/IP nội bộ, loopback, link-local và cloud metadata để chống SSRF."""
    bare = host.strip().strip("[]").rstrip(".").lower()
    if not bare:
        raise InvalidUrlError("URL thiếu host")
    if bare in _BLOCKED_HOSTS or bare.endswith(_BLOCKED_HOST_SUFFIXES):
        raise InvalidUrlError("URL không được trỏ tới địa chỉ nội bộ hoặc loopback")
    ip = _parse_ip_literal(bare)
    if ip is not None:
        if _is_blocked_ip(ip):
            raise InvalidUrlError("URL không được trỏ tới IP nội bộ, loopback hoặc metadata")
        return
    if "." not in bare:
        raise InvalidUrlError("host phải là tên miền công khai hợp lệ")
    if not resolve_dns:
        return
    try:
        infos = socket.getaddrinfo(bare, None, type=socket.SOCK_STREAM)
    except OSError:
        return
    for info in infos:
        addr = str(info[4][0]).split("%", 1)[0]
        try:
            resolved = ipaddress.ip_address(addr)
        except ValueError:
            continue
        if _is_blocked_ip(resolved):
            raise InvalidUrlError("tên miền phân giải về địa chỉ nội bộ bị chặn")


def validate_public_url(url: str, *, resolve_dns: bool = False) -> None:
    """Kiểm tra URL HTTP(S) trỏ tới địa chỉ công khai hợp lệ (giữ nguyên scheme gốc)."""
    raw = (url or "").strip()
    if not raw:
        raise InvalidUrlError("URL trống")
    try:
        parts = urlsplit(raw)
        host = parts.hostname
    except ValueError as e:
        raise InvalidUrlError(f"URL sai dạng: {e}") from e
    if parts.scheme.lower() not in DEFAULT_PORTS:
        raise InvalidUrlError("chỉ nhận URL http hoặc https")
    if not host:
        raise InvalidUrlError("URL thiếu host")
    try:
        ascii_host = host.encode("idna").decode("ascii")
    except UnicodeError as e:
        raise InvalidUrlError("host không hợp lệ") from e
    validate_public_host(ascii_host, resolve_dns=resolve_dns)


def normalize_product_url(url: str) -> str:
    """Chuẩn hoá `website_url` của product. Hai URL ra cùng chuỗi thì coi là cùng product.

    Quy tắc:
    1. Cắt khoảng trắng hai đầu; trong URL không được có khoảng trắng hay ký tự điều khiển.
    2. Chỉ nhận `http` / `https` (hạ chữ thường). `http` đổi thành `https`.
    3. Từ chối URL có `user:pass@`.
    4. Host hạ chữ thường; tên miền IDN đổi sang punycode. Giữ `www.`.
    5. Bỏ port mặc định của scheme gốc (http:80, https:443); port khác giữ.
    6. Bỏ fragment (`#...`).
    7. Bỏ tham số theo dõi (`utm_*`, `ref`, `fbclid`, `gclid`); các query còn lại giữ nguyên
       giá trị và sắp theo tên tham số.
    8. Giữ path và chữ hoa/thường của path (Copilot, Notion là product theo path, qa-log #10);
       bỏ `/` cuối. URL gốc ra dạng `https://example.com` (không có `/`).

    Raise `InvalidUrlError` nếu URL không hợp lệ.
    """
    url = (url or "").strip()
    if not url:
        raise InvalidUrlError("URL trống")
    if re.search(r"[\s\x00-\x1f\x7f]", url):
        raise InvalidUrlError("URL chứa khoảng trắng hoặc ký tự điều khiển")
    try:
        parts = urlsplit(url)
        port = parts.port
        host = parts.hostname
    except ValueError as e:
        raise InvalidUrlError(f"URL sai dạng: {e}") from e

    scheme = parts.scheme.lower()
    if scheme not in DEFAULT_PORTS:
        raise InvalidUrlError("chỉ nhận URL http hoặc https")
    if parts.username is not None or parts.password is not None or "@" in parts.netloc:
        raise InvalidUrlError("URL không được chứa user:pass@")
    if not host:
        raise InvalidUrlError("URL thiếu host")
    try:
        host = host.encode("idna").decode("ascii")
    except UnicodeError as e:
        raise InvalidUrlError("host không hợp lệ") from e
    validate_public_host(host, resolve_dns=False)
    if ":" in host:  # IPv6: hostname đã bỏ ngoặc vuông
        host = f"[{host}]"

    netloc = host if port is None or port == DEFAULT_PORTS[scheme] else f"{host}:{port}"
    path = parts.path.rstrip("/")
    return urlunsplit(("https", netloc, path, _clean_query(parts.query), ""))


def _clean_query(query: str) -> str:
    kept: list[tuple[str, str]] = []
    for segment in query.split("&"):
        if not segment:
            continue
        name = unquote_plus(segment.split("=", 1)[0]).lower()
        if name in TRACKING_PARAMS or name.startswith(TRACKING_PREFIXES):
            continue
        kept.append((name, segment))
    kept.sort(key=lambda item: item[0])  # sort ổn định: cùng tên giữ thứ tự gốc
    return "&".join(segment for _, segment in kept)


def normalize_page_url(url: str) -> str:
    """Định danh trang trong một lần crawl: bỏ query, fragment, `/` cuối; scheme, host chữ thường.

    Có thể raise `ValueError` nếu URL sai dạng (link rác trên trang); nơi gọi tự bỏ qua.
    """
    parts = urlsplit(url)
    path = parts.path or "/"
    if len(path) > 1:
        path = path.rstrip("/") or "/"
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), path, "", ""))

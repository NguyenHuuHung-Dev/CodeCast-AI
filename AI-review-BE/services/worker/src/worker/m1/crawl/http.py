"""HTTP đơn giản cho robots.txt và sitemap (không render JS). Adapter để test thay bằng fake."""

from __future__ import annotations

import asyncio
import socket
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from http.client import HTTPMessage
from typing import IO, Protocol

from worker.m1.url import InvalidUrlError, validate_public_url


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(
        self,
        req: urllib.request.Request,
        fp: IO[bytes],
        code: int,
        msg: str,
        headers: HTTPMessage,
        newurl: str,
    ) -> urllib.request.Request | None:
        validate_public_url(newurl, resolve_dns=True)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


@dataclass
class HttpResponse:
    status: int | None  # None = không nhận được response (DNS, kết nối, timeout)
    body: bytes = b""
    headers: dict[str, str] = field(default_factory=dict)  # tên header viết thường
    error: str = ""
    timed_out: bool = False


class HttpClient(Protocol):
    async def get(self, url: str) -> HttpResponse: ...


class UrllibHttpClient:
    """GET bằng urllib với UA dự án (RobotFileParser.read() dùng UA Python-urllib nên bỏ)."""

    def __init__(self, user_agent: str, timeout_s: float) -> None:
        self._user_agent = user_agent
        self._timeout_s = timeout_s

    async def get(self, url: str) -> HttpResponse:
        return await asyncio.to_thread(self._get_sync, url)

    def _get_sync(self, url: str) -> HttpResponse:
        try:
            validate_public_url(url, resolve_dns=True)
            req = urllib.request.Request(
                url, headers={"User-Agent": self._user_agent, "Accept-Encoding": "identity"}
            )
            opener = urllib.request.build_opener(_SafeRedirectHandler())
            with opener.open(req, timeout=self._timeout_s) as resp:
                headers = {k.lower(): v for k, v in resp.headers.items()}
                return HttpResponse(resp.status, resp.read(), headers)
        except InvalidUrlError as e:
            return HttpResponse(None, b"", {}, f"InvalidUrlError: {e}", False)
        except urllib.error.HTTPError as e:
            # Đọc ít byte để dò trang challenge; lỗi HTTP không cần cả body
            headers = {k.lower(): v for k, v in e.headers.items()}
            return HttpResponse(e.code, e.read(4096), headers, str(e))
        except Exception as e:  # noqa: BLE001 — mọi lỗi mạng đều thành response status=None
            reason = getattr(e, "reason", e)
            timed_out = isinstance(e, TimeoutError | socket.timeout) or isinstance(
                reason, TimeoutError | socket.timeout
            )
            return HttpResponse(None, b"", {}, f"{type(e).__name__}: {e}", timed_out)

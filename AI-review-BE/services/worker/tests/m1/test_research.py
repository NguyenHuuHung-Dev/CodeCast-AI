"""Unit test cho Research Lần 2 (M1): ưu tiên tuyệt đối dữ liệu cào trực tiếp từ máy."""

from __future__ import annotations

import asyncio
from typing import Any

from worker.m1.llm import LLM, LLMSettings
from worker.m1.llm.fixture import FixtureTransport
from worker.m1.research import (
    ResearchDocument,
    analyze_pkb_gaps,
    merge_direct_priority,
    research_enrich_pkb,
)


def _direct_pkb() -> tuple[dict[str, Any], list[dict[str, Any]]]:
    data: dict[str, Any] = {
        "schema_version": "0.3",
        "identity": {
            "name": {
                "value": "AcmeAI",
                "origin": "crawled",
                "source_id": "src_01",
                "evidence": "AcmeAI automates workflows",
            },
            "website": "https://acme.ai",
            "product_kind": "software",
            "description": {
                "value": "Direct machine description from homepage",
                "origin": "crawled",
                "source_id": "src_01",
                "evidence": "Direct machine description from homepage",
            },
            "models": [],
        },
        "pricing": {
            "region": "VN",
            "locale": "vi",
            "plans": [
                {
                    "name": "Pro",
                    "currency": "USD",
                    "list_price": 20.0,
                    "price_unit": "month",
                    "billing_cycle": "monthly",
                    "price_text": "$20/month",
                    "origin": "crawled",
                    "source_id": "src_02",
                    "evidence": "Pro plan is $20/month",
                }
            ],
            "usage_prices": [],
            "other_views": [],
        },
        "features": [
            {
                "id": "f1",
                "name": "Fast Export",
                "description": "Export directly from machine crawl",
                "screenshot_ids": [],
                "origin": "crawled",
                "source_id": "src_01",
                "evidence": "Fast Export in one click",
            }
        ],
        "use_cases": [],
        "limitations": [],
        "audiences": [],
        "usp": [],
    }
    sources = [
        {
            "id": "src_01",
            "url": "https://acme.ai/",
            "page_type": "other",
            "fetched_at": "2026-11-28T00:00:00Z",
            "content_hash": "hash1",
            "region": "VN",
            "locale": "vi",
            "variant": "fit",
        },
        {
            "id": "src_02",
            "url": "https://acme.ai/pricing",
            "page_type": "pricing",
            "fetched_at": "2026-11-28T00:00:00Z",
            "content_hash": "hash2",
            "region": "VN",
            "locale": "vi",
            "variant": "raw",
        },
    ]
    return data, sources


def test_merge_direct_priority_never_overwrites_direct_machine_data() -> None:
    direct_data, direct_sources = _direct_pkb()
    res_doc = ResearchDocument(
        source_id="src_03",
        url="https://reviews.example.com/acme",
        page_type="research_web",
        text=(
            "AcmeAI Pro costs $99/month in an outdated blog. "
            "Enterprise plan is Custom pricing. "
            "Great for marketing teams. "
            "Supports Team Collaboration and Analytics."
        ),
        fetched_at="2026-11-28T00:05:00Z",
        content_hash="hash3",
        title="External review",
    )
    research_patch = {
        "identity": {
            "name": {
                "value": "Wrong Name From Blog",
                "origin": "crawled",
                "source_id": "src_03",
                "evidence": "AcmeAI Pro costs $99/month",
            },
            "description": {
                "value": "Should NOT overwrite direct description",
                "origin": "crawled",
                "source_id": "src_03",
                "evidence": "Great for marketing teams",
            },
            "category": {
                "value": "Workflow Automation",
                "origin": "crawled",
                "source_id": "src_03",
                "evidence": "Great for marketing teams",
            },
            "models": [],
        },
        "pricing": {
            "plans": [
                {
                    "name": "Pro",
                    "currency": "USD",
                    "list_price": 99.0,
                    "price_unit": "month",
                    "billing_cycle": "monthly",
                    "price_text": "$99/month",
                    "origin": "crawled",
                    "source_id": "src_03",
                    "evidence": "AcmeAI Pro costs $99/month in an outdated blog.",
                },
                {
                    "name": "Enterprise",
                    "currency": None,
                    "list_price": None,
                    "price_text": "Custom pricing",
                    "origin": "crawled",
                    "source_id": "src_03",
                    "evidence": "Enterprise plan is Custom pricing.",
                },
            ],
            "usage_prices": [],
            "other_views": [],
        },
        "features": [
            {
                "name": "Fast Export",
                "description": "Duplicate should be skipped",
                "origin": "crawled",
                "source_id": "src_03",
                "evidence": "Fast Export",
            },
            {
                "name": "Team Collaboration",
                "description": "Share workspaces in real time",
                "origin": "crawled",
                "source_id": "src_03",
                "evidence": "Supports Team Collaboration and Analytics.",
            },
        ],
        "use_cases": [
            {
                "title": "Marketing campaign automation",
                "origin": "crawled",
                "source_id": "src_03",
                "evidence": "Great for marketing teams.",
            }
        ],
        "audiences": [
            {
                "segment": "Marketing teams",
                "jtbd": "Automate repetitive tasks",
                "origin": "crawled",
                "source_id": "src_03",
                "evidence": "Great for marketing teams.",
            }
        ],
        "usp": [
            {
                "text": "Real-time team workspaces",
                "origin": "crawled",
                "source_id": "src_03",
                "evidence": "Supports Team Collaboration and Analytics.",
            }
        ],
        "limitations": [],
    }

    merged, sources, report, warnings = merge_direct_priority(
        direct_pkb=direct_data,
        research_patch=research_patch,
        direct_sources=direct_sources,
        research_docs=[res_doc],
    )

    assert not warnings
    # Dữ liệu cào trực tiếp từ máy được giữ nguyên 100%
    assert merged["identity"]["name"]["value"] == "AcmeAI"
    assert merged["identity"]["description"]["value"] == "Direct machine description from homepage"
    assert merged["pricing"]["plans"][0]["name"] == "Pro"
    assert merged["pricing"]["plans"][0]["list_price"] == 20.0
    assert merged["features"][0]["id"] == "f1"
    assert merged["features"][0]["description"] == "Export directly from machine crawl"

    # Phần còn thiếu được Research Lần 2 bổ sung
    assert merged["identity"]["category"]["value"] == "Workflow Automation"
    assert len(merged["pricing"]["plans"]) == 2
    assert merged["pricing"]["plans"][1]["name"] == "Enterprise"
    assert [f["id"] for f in merged["features"]] == ["f1", "f2"]
    assert merged["features"][1]["name"] == "Team Collaboration"
    assert len(merged["use_cases"]) == 1
    assert len(merged["audiences"]) == 1
    assert len(merged["usp"]) == 1

    # Nguồn & báo cáo minh bạch
    assert len(sources) == 3
    assert sources[2]["id"] == "src_03"
    assert sources[2]["page_type"] == "research_web"
    assert report["strategy"] == "direct_crawl_priority"
    assert report["direct_sources_count"] == 2
    assert report["research_sources_count"] == 1
    assert "identity.category" in report["filled_missing_fields"]
    assert "identity.description" in report["preserved_direct_fields"]
    assert report["added_counts"]["features"] == 1
    assert report["added_counts"]["plans"] == 1


def test_research_enrich_pkb_end_to_end_with_fake_search_and_llm() -> None:
    direct_data, direct_sources = _direct_pkb()
    assert "identity.category" in analyze_pkb_gaps(direct_data)
    assert "audiences" in analyze_pkb_gaps(direct_data)

    llm_response = {
        "data": {
            "identity": {
                "category": {
                    "value": "AI SaaS",
                    "origin": "crawled",
                    "source_id": "src_03",
                    "evidence": "AcmeAI is an AI SaaS for creators",
                }
            },
            "pricing": {"plans": [], "usage_prices": [], "other_views": []},
            "features": [
                {
                    "name": "API Webhooks",
                    "description": "Trigger external apps",
                    "origin": "crawled",
                    "source_id": "src_03",
                    "evidence": "Includes API Webhooks for automation",
                }
            ],
            "use_cases": [],
            "limitations": [],
            "audiences": [
                {
                    "segment": "Solo creators",
                    "jtbd": None,
                    "origin": "crawled",
                    "source_id": "src_03",
                    "evidence": "AcmeAI is an AI SaaS for creators",
                }
            ],
            "usp": [],
        },
        "usage_metadata": {"prompt_token_count": 1200, "candidates_token_count": 300},
        "finish_reason": "STOP",
    }
    llm = LLM(FixtureTransport([llm_response]), LLMSettings(provider="fixture"))

    async def fake_search(query: str) -> list[dict[str, str]]:
        return [
            {
                "title": "AcmeAI Review",
                "url": "https://blog.example.com/acme-review",
                "snippet": (
                    "AcmeAI is an AI SaaS for creators. Includes API Webhooks for automation."
                ),
            }
        ]

    async def fake_fetch(url: str) -> tuple[str, str] | None:
        return (
            "AcmeAI Review",
            "AcmeAI is an AI SaaS for creators. Includes API Webhooks for automation. "
            "Works well for solo makers and agencies looking for speed.",
        )

    res = asyncio.run(
        research_enrich_pkb(
            direct_pkb=direct_data,
            direct_sources=direct_sources,
            website_url="https://acme.ai",
            llm=llm,
            searcher=fake_search,
            fetcher=fake_fetch,
        )
    )

    assert res.data["identity"]["name"]["value"] == "AcmeAI"
    assert res.data["identity"]["category"]["value"] == "AI SaaS"
    assert len(res.data["features"]) == 2
    assert res.data["features"][1]["name"] == "API Webhooks"
    assert res.report["direct_sources_count"] == 2
    assert res.report["research_sources_count"] >= 1
    assert len(res.cost_breakdown["items"]) == 1

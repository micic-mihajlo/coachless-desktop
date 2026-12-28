"""FastAPI backend serving Coachless.gg data, Data Dragon icons, and live LCU state."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from coachless_mcp import server as mcp_server
from coachless_mcp.client import has_pro_auth
from coachless_mcp.constants import DDRAGON_BASE
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .lcu import fetch_champ_select_state

STATIC_DIR = Path(__file__).parent / "static"
ENV_FILE = Path.cwd() / ".env"

app = FastAPI(title="Coachless Desktop", version="0.1.0")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Extra icon lookup tables loaded once alongside DataDragonCache
_icon_meta: dict[str, Any] = {
    "loaded": False,
    "version": None,
    "champ_key_by_id": {},
    "rune_icon_by_name": {},
    "spell_key_by_name": {},
    "item_id_by_name": {},
}


def _load_local_env() -> None:
    """Load COACHLESS_COOKIE / COACHLESS_AUTH_HEADER from local .env if present."""
    if not ENV_FILE.is_file():
        return
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key in ("COACHLESS_COOKIE", "COACHLESS_AUTH_HEADER") and val:
            os.environ.setdefault(key, val)


_load_local_env()


async def _ensure_icons_loaded() -> None:
    async with mcp_server.coachless_client.create_http_client() as client:
        await mcp_server.ddragon.ensure_loaded(client)
        version = mcp_server.ddragon.version
        if _icon_meta["loaded"] and _icon_meta["version"] == version:
            return

        base = f"{DDRAGON_BASE}/cdn/{version}/data/en_US"
        champ_resp = await client.get(f"{base}/champion.json")
        rune_resp = await client.get(f"{base}/runesReforged.json")
        spell_resp = await client.get(f"{base}/summoner.json")

        champ_key_by_id: dict[int, str] = {}
        for key, info in champ_resp.json()["data"].items():
            champ_key_by_id[int(info["key"])] = key

        rune_icon_by_name: dict[str, str] = {}
        for tree in rune_resp.json():
            rune_icon_by_name[tree["name"]] = f"{DDRAGON_BASE}/cdn/img/{tree['icon']}"
            for slot in tree.get("slots", []):
                for rune in slot.get("runes", []):
                    rune_icon_by_name[rune["name"]] = f"{DDRAGON_BASE}/cdn/img/{rune['icon']}"

        spell_key_by_name: dict[str, str] = {}
        for key, info in spell_resp.json()["data"].items():
            spell_key_by_name[info["name"]] = f"{DDRAGON_BASE}/cdn/{version}/img/spell/{key}.png"

        item_id_by_name: dict[str, int] = {}
        for iid, iname in mcp_server.ddragon.items_by_id.items():
            # Prefer standard SR item IDs over special arena/mode duplicates when names collide
            if iname not in item_id_by_name or iid < item_id_by_name[iname]:
                item_id_by_name[iname] = iid

        _icon_meta.update(
            {
                "loaded": True,
                "version": version,
                "champ_key_by_id": champ_key_by_id,
                "rune_icon_by_name": rune_icon_by_name,
                "spell_key_by_name": spell_key_by_name,
                "item_id_by_name": item_id_by_name,
            }
        )


def _champ_icon(cid: int) -> str | None:
    key = _icon_meta["champ_key_by_id"].get(cid)
    version = _icon_meta["version"]
    if not key or not version:
        return None
    return f"{DDRAGON_BASE}/cdn/{version}/img/champion/{key}.png"


def _champ_splash(cid: int) -> str | None:
    key = _icon_meta["champ_key_by_id"].get(cid)
    if not key:
        return None
    return f"{DDRAGON_BASE}/cdn/img/champion/splash/{key}_0.jpg"


def _item_icon(name: str) -> str | None:
    iid = _icon_meta["item_id_by_name"].get(name)
    version = _icon_meta["version"]
    if not iid or not version:
        return None
    return f"{DDRAGON_BASE}/cdn/{version}/img/item/{iid}.png"


def _rune_icon(name: str) -> str | None:
    return _icon_meta["rune_icon_by_name"].get(name)


def _spell_icon(name: str) -> str | None:
    return _icon_meta["spell_key_by_name"].get(name)


def _decorate_builds(data: dict[str, Any]) -> dict[str, Any]:
    cid = mcp_server.ddragon.resolve_champion_id(data["champion"])
    data["championIcon"] = _champ_icon(cid)
    data["championSplash"] = _champ_splash(cid)
    if data.get("vs"):
        vs_cid = mcp_server.ddragon.resolve_champion_id(data["vs"])
        data["vsIcon"] = _champ_icon(vs_cid)
        data["vsSplash"] = _champ_splash(vs_cid)

    for b in data.get("builds") or []:
        b["keystoneIcon"] = _rune_icon(b["keystone"])
        b["primaryTreeIcon"] = _rune_icon(b["primaryTree"])
        b["secondaryTreeIcon"] = _rune_icon(b["secondaryTree"])
        b["firstItemIcon"] = _item_icon(b["firstItem"])
        b["secondItemIcon"] = _item_icon(b["secondItem"])
        b["starterItems"] = [
            {"name": s, "icon": _item_icon(s)} for s in (b.get("starters") or [])
        ]
        b["runeItems"] = [
            {"name": r, "icon": _rune_icon(r)} for r in (b.get("selectedRunes") or [])
        ]
        for rs in b.get("topWpaRunes") or []:
            rs["icon"] = _rune_icon(rs["rune"])

    for sd in data.get("spellDuos") or []:
        sd["spellItems"] = [
            {"name": s, "icon": _spell_icon(s)} for s in (sd.get("spells") or [])
        ]
    return data


class ProAuthPayload(BaseModel):
    cookie: str = ""
    auth_header: str = ""
    persist: bool = True


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/meta")
async def get_meta() -> dict[str, Any]:
    await _ensure_icons_loaded()
    patches = await mcp_server.list_patches(limit=6)
    champions = sorted(
        [
            {"id": cid, "name": name, "icon": _champ_icon(cid)}
            for cid, name in mcp_server.ddragon.champions_by_id.items()
        ],
        key=lambda c: c["name"],
    )
    return {
        "patch": patches["latest"],
        "patches": patches["patches"],
        "ddragonVersion": _icon_meta["version"],
        "proAuthConfigured": has_pro_auth(),
        "champions": champions,
    }


@app.get("/api/builds")
async def get_builds(
    champion: str = Query(...),
    role: str = Query("top"),
    rank: str = Query("emerald_plus"),
    vs: str | None = Query(None),
    patch_additions: int = Query(0, ge=0, le=5),
) -> dict[str, Any]:
    try:
        await _ensure_icons_loaded()
        data = await mcp_server.get_champion_builds(
            champion=champion,
            role=role,
            rank=rank,
            vs=vs or None,
            patch_additions=patch_additions,
            auto_fallback=True,
        )
        return _decorate_builds(data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/tier-list")
async def get_tier_list(
    role: str = Query("all"),
    rank: str = Query("emerald_plus"),
    min_games: int = Query(1000, ge=0),
    max_pick_rate: float | None = Query(None),
    sort_by: str = Query("winrate"),
    limit: int = Query(50, ge=1, le=200),
) -> dict[str, Any]:
    try:
        await _ensure_icons_loaded()
        data = await mcp_server.get_tier_list(
            role=role,
            rank=rank,
            min_games=min_games,
            max_pick_rate=max_pick_rate,
            sort_by=sort_by,
            limit=limit,
        )
        for row in data.get("champions") or []:
            row["icon"] = _champ_icon(int(row["championId"]))
        return data
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/fun-builds")
async def get_fun_builds(
    role: str = Query("all"),
    rank: str = Query("emerald_plus"),
    min_winrate: float = Query(51.0),
    max_pick_rate: float = Query(2.5),
    min_games: int = Query(3000, ge=0),
    limit: int = Query(12, ge=1, le=30),
) -> dict[str, Any]:
    try:
        await _ensure_icons_loaded()
        data = await mcp_server.find_fun_builds(
            role=role,
            rank=rank,
            min_winrate=min_winrate,
            max_pick_rate=max_pick_rate,
            min_games=min_games,
            limit=limit,
        )
        for item in data.get("funBuilds") or []:
            cid = mcp_server.ddragon.resolve_champion_id(item["champion"])
            item["icon"] = _champ_icon(cid)
            item["splash"] = _champ_splash(cid)
            item["keystoneIcon"] = _rune_icon(item["keystone"])
            item["firstItemIcon"] = _item_icon(item["firstItem"])
            item["secondItemIcon"] = _item_icon(item.get("secondItem", "None"))
        return data
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/lcu/status")
async def get_lcu_status(rank: str = Query("emerald_plus")) -> dict[str, Any]:
    await _ensure_icons_loaded()
    state = await fetch_champ_select_state()
    if not state.get("inChampSelect"):
        return state

    def _enrich_slot(slot: dict[str, Any]) -> dict[str, Any]:
        cid = int(slot.get("championId") or 0)
        return {
            **slot,
            "championName": mcp_server.ddragon.champion_name(cid) if cid else "Picking...",
            "icon": _champ_icon(cid) if cid else None,
        }

    state["allies"] = [_enrich_slot(a) for a in state.get("allies") or []]
    state["enemies"] = [_enrich_slot(e) for e in state.get("enemies") or []]

    lp = state["localPlayer"]
    local_cid = int(lp.get("championId") or 0)
    opp_cid = int(state.get("laneOpponentId") or 0)

    if local_cid:
        cname = mcp_server.ddragon.champion_name(local_cid)
        vs_name = mcp_server.ddragon.champion_name(opp_cid) if opp_cid else None
        lp["championName"] = cname
        lp["icon"] = _champ_icon(local_cid)
        builds = await mcp_server.get_champion_builds(
            champion=cname,
            role=lp.get("role") or "top",
            rank=rank,
            vs=vs_name,
            auto_fallback=True,
        )
        state["recommendedBuilds"] = _decorate_builds(builds)
    else:
        lp["championName"] = None
        lp["icon"] = None
        state["recommendedBuilds"] = None

    return state


@app.post("/api/settings/pro-auth")
async def save_pro_auth(payload: ProAuthPayload) -> dict[str, Any]:
    cookie = payload.cookie.strip()
    auth_header = payload.auth_header.strip()
    if cookie:
        os.environ["COACHLESS_COOKIE"] = cookie
    else:
        os.environ.pop("COACHLESS_COOKIE", None)
    if auth_header:
        os.environ["COACHLESS_AUTH_HEADER"] = auth_header
    else:
        os.environ.pop("COACHLESS_AUTH_HEADER", None)

    if payload.persist:
        lines = []
        if cookie:
            lines.append(f'COACHLESS_COOKIE="{cookie}"')
        if auth_header:
            lines.append(f'COACHLESS_AUTH_HEADER="{auth_header}"')
        ENV_FILE.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")

    return {"proAuthConfigured": has_pro_auth()}

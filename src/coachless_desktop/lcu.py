"""Read-only League Client (LCU) detector for live Champ Select state."""

from __future__ import annotations

import base64
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

LCU_POSITION_TO_ROLE: dict[str, str] = {
    "top": "top",
    "jungle": "jungle",
    "middle": "mid",
    "mid": "mid",
    "bottom": "bot",
    "bot": "bot",
    "utility": "support",
    "support": "support",
}

DEFAULT_LOCKFILE_PATHS = [
    Path(r"C:\Riot Games\League of Legends\lockfile"),
    Path(r"D:\Riot Games\League of Legends\lockfile"),
    Path(r"E:\Riot Games\League of Legends\lockfile"),
    Path(r"C:\Program Files\Riot Games\League of Legends\lockfile"),
]


@dataclass
class LCUCredentials:
    process_name: str
    pid: int
    port: int
    password: str
    protocol: str

    @property
    def base_url(self) -> str:
        return f"{self.protocol}://127.0.0.1:{self.port}"

    @property
    def auth_header(self) -> str:
        raw = f"riot:{self.password}".encode()
        return f"Basic {base64.b64encode(raw).decode('ascii')}"


def parse_lockfile_content(content: str) -> LCUCredentials:
    """Parse League lockfile string 'process:pid:port:password:protocol'."""
    parts = content.strip().split(":")
    if len(parts) != 5:
        raise ValueError(f"Unexpected lockfile format: expected 5 fields, got {len(parts)}")
    return LCUCredentials(
        process_name=parts[0],
        pid=int(parts[1]),
        port=int(parts[2]),
        password=parts[3],
        protocol=parts[4],
    )


def find_lcu_credentials() -> LCUCredentials | None:
    """Locate the active League client lockfile on Windows (read-only)."""
    custom_path = os.environ.get("LEAGUE_LOCKFILE", "").strip()
    candidates = [Path(custom_path)] if custom_path else []
    candidates.extend(DEFAULT_LOCKFILE_PATHS)

    for path in candidates:
        try:
            if path.is_file():
                text = path.read_text(encoding="utf-8", errors="ignore").strip()
                if text:
                    return parse_lockfile_content(text)
        except OSError:
            continue
    return None


async def fetch_champ_select_state() -> dict[str, Any]:
    """Poll the local League Client for read-only Champ Select state."""
    creds = find_lcu_credentials()
    if creds is None:
        return {
            "connected": False,
            "inChampSelect": False,
            "message": "League client not detected. Start League of Legends to enable live sync.",
        }

    headers = {
        "Authorization": creds.auth_header,
        "Accept": "application/json",
    }
    try:
        # Local LCU uses a self-signed localhost certificate.
        async with httpx.AsyncClient(verify=False, timeout=2.5, headers=headers) as client:
            resp = await client.get(f"{creds.base_url}/lol-champ-select/v1/session")
            if resp.status_code == 404:
                return {
                    "connected": True,
                    "inChampSelect": False,
                    "message": "Connected to League client — waiting for Champ Select.",
                }
            if resp.status_code != 200:
                return {
                    "connected": True,
                    "inChampSelect": False,
                    "message": f"Connected to League client (status {resp.status_code}).",
                }
            session = resp.json()
    except httpx.HTTPError:
        return {
            "connected": False,
            "inChampSelect": False,
            "message": "League lockfile found, but client is not responding yet.",
        }

    local_cell_id = session.get("localPlayerCellId")
    my_team_raw = session.get("myTeam") or []
    their_team_raw = session.get("theirTeam") or []

    # Build map of hovered/in-progress picks from actions so hovered champs show up immediately.
    action_intents: dict[int, int] = {}
    for group in session.get("actions") or []:
        for act in group:
            if act.get("type") == "pick" and act.get("championId"):
                action_intents[int(act["actorCellId"])] = int(act["championId"])

    def _extract_member(m: dict[str, Any]) -> dict[str, Any]:
        cell_id = int(m.get("cellId", -1))
        champ_id = (
            int(m.get("championId") or 0)
            or action_intents.get(cell_id, 0)
            or int(m.get("championPickIntent") or 0)
        )
        raw_pos = str(m.get("assignedPosition") or "").strip().lower()
        role = LCU_POSITION_TO_ROLE.get(raw_pos)
        return {
            "cellId": cell_id,
            "championId": champ_id,
            "role": role,
            "isLocalPlayer": cell_id == local_cell_id,
        }

    allies = [_extract_member(m) for m in my_team_raw]
    enemies = [_extract_member(m) for m in their_team_raw]

    local_player = next((a for a in allies if a["isLocalPlayer"]), None)
    local_role = local_player["role"] if local_player else None
    local_champ_id = local_player["championId"] if local_player else 0

    # Try to match enemy lane opponent by assignedPosition if present.
    lane_opponent_id = 0
    if local_role:
        for e in enemies:
            if e["role"] == local_role and e["championId"]:
                lane_opponent_id = e["championId"]
                break

    return {
        "connected": True,
        "inChampSelect": True,
        "localPlayer": {
            "championId": local_champ_id,
            "role": local_role or "top",
        },
        "laneOpponentId": lane_opponent_id,
        "allies": allies,
        "enemies": enemies,
    }

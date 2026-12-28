# Coachless Desktop

A lightweight native Windows desktop companion app for League of Legends powered by [Coachless.gg](https://coachless.gg) WPA data and [`coachless-mcp`](https://github.com/micic-mihajlo/coachless-mcp).

## Features

- **⚡ Live Champ Select Sync (Read-Only LCU)** — Automatically detects your running League of Legends client, assigned role, hovered/locked champion, and enemy lane opponent, loading your Coachless build in real time.
- **🛡️ Builds & Matchups** — Search any champion + role + optional enemy matchup (`vs`) with Riot Data Dragon icons for items, keystones, runes, and summoner spells, plus highest-WPA rune highlights.
- **🎲 Off-Meta Roulette** — Filter high-winrate, low-pickrate off-meta picks and spin the roulette button for an instant spicy build.
- **🏆 Champion Tier List** — Filterable, sortable tier list with an **Off-Meta Only (≤2.5% PR)** toggle; click any row to jump straight to its full build.
- **Optional Coachless Pro Auth** — Configure your own `COACHLESS_COOKIE` in the in-app settings modal (saved locally to `.env`, never committed).

## Quick Start

Requires Python 3.11–3.13 and [`uv`](https://docs.astral.sh/uv/).

```bash
git clone https://github.com/micic-mihajlo/coachless-desktop.git
cd coachless-desktop
uv sync
uv run coachless-desktop
```

Prefer opening in your browser instead of a native WebView2 window?

```bash
uv run coachless-desktop --browser
```

## Development & Testing

```bash
uv sync --extra dev
uv run pytest
uv run ruff check .
```

## License

MIT

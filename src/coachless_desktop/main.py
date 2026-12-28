"""Desktop entrypoint launching FastAPI inside a native pywebview window."""

from __future__ import annotations

import argparse
import socket
import threading
import time
import webbrowser

import uvicorn

from .api import app


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _run_server(host: str, port: int) -> None:
    config = uvicorn.Config(app, host=host, port=port, log_level="warning")
    server = uvicorn.Server(config)
    server.run()


def main() -> None:
    parser = argparse.ArgumentParser(description="Coachless Desktop Companion App")
    parser.add_argument(
        "--browser",
        action="store_true",
        help="Open in your default web browser instead of a native desktop window.",
    )
    parser.add_argument("--port", type=int, default=0, help="Local port (0 = auto).")
    args = parser.parse_args()

    host = "127.0.0.1"
    port = args.port or _find_free_port()
    url = f"http://{host}:{port}"

    server_thread = threading.Thread(target=_run_server, args=(host, port), daemon=True)
    server_thread.start()
    time.sleep(0.6)

    if args.browser:
        print(f"Coachless Desktop running at {url}")
        webbrowser.open(url)
        try:
            while server_thread.is_alive():
                time.sleep(0.5)
        except KeyboardInterrupt:
            return
        return

    try:
        import webview

        webview.create_window(
            title="Coachless Desktop",
            url=url,
            width=1280,
            height=840,
            min_size=(960, 660),
            background_color="#090d16",
        )
        webview.start()
    except Exception as exc:
        print(f"Native window unavailable ({exc}); opening {url} in browser...")
        webbrowser.open(url)
        try:
            while server_thread.is_alive():
                time.sleep(0.5)
        except KeyboardInterrupt:
            return


if __name__ == "__main__":
    main()

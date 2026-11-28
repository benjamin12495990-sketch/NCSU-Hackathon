"""Serve a built copy of Formulation Designer on this computer only.

  python run_local.py              choose a free port, open the page in the default browser
  python run_local.py --no-open    print the address and wait
  python run_local.py --port 8080  use this port

Needs Python 3.8 or later and nothing else. The page and its models run in the browser; this program only hands out the files in the
dist folder next to it (made by `npm run build`, or shipped inside the portable folder from scripts/package_local.py). It listens on
127.0.0.1, so other computers on the network cannot reach it. Stop it with Ctrl+C.
"""
import argparse
import functools
import http.server
import json
import sys
import webbrowser
from pathlib import Path

# Stated here, not looked up: on Windows Python takes these from the registry, where .js is often "text/plain", and a browser refuses to
# run a script module served as plain text (the page would stay blank).
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
         '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
         '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
         '.map': 'application/json'}


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **TYPES}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')   # a newer build in the same folder is picked up on reload
        super().end_headers()

    def do_POST(self):
        # The hosted site has a server route that designs mixes; this local copy has none. Say so in the form the page shows.
        body = json.dumps({'error': 'this local copy has no server. Use "Design mixes": it runs the same search in this browser.'}).encode()
        self.send_response(501)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):   # one line per request would bury the address printed at start
        pass


class Server(http.server.ThreadingHTTPServer):
    # On Windows the address-reuse option lets a second program listen on a port that is already taken, so a busy --port would not
    # be reported. Elsewhere it only lets the same port be used again straight after a stop.
    allow_reuse_address = sys.platform != 'win32'


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--port', type=int, default=0, help='local port (default: any free port)')
    parser.add_argument('--no-open', action='store_true', help='print the address without opening a browser')
    args = parser.parse_args(argv)

    site = Path(__file__).resolve().parent / 'dist'
    if not (site / 'index.html').is_file():
        parser.error(f'the built site was not found in {site}. In the repository, run "npm run build" first.')
    try:
        server = Server(('127.0.0.1', args.port), functools.partial(Handler, directory=str(site)))
    except (OSError, OverflowError) as e:   # taken, not permitted, or not a port number at all
        parser.error(f'port {args.port} cannot be used ({getattr(e, "strerror", None) or e}). Leave --port out to pick a free one.')
    server.daemon_threads = True
    url = f'http://127.0.0.1:{server.server_port}/'
    print(f'Formulation Designer is running on this computer at {url}\nKeep this window open while you use it. Press Ctrl+C here to stop.', flush=True)
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')
    finally:
        server.server_close()
    return 0


if __name__ == '__main__':
    sys.exit(main())

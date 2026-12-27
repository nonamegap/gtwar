#!/usr/bin/env python3
# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""GTWAR starten:  python3 start.py   (Beenden mit Ctrl+C)"""
import http.server, os, pathlib, subprocess, sys, threading, webbrowser

ROOT = pathlib.Path(__file__).resolve().parent
PORT = int(os.environ.get('PORT', 8123))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream'}
    def translate_path(self, path):  # nur game/ und data/tiles/ sind sichtbar
        tiles = path.startswith('/tiles/'); self.directory = str(ROOT / ('data' if tiles else 'game'))
        return super().translate_path(path)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); super().end_headers()
    def log_message(self, *a): pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # Browser oeffnen viele Verbindungen auf einmal
    daemon_threads = True


def show(url):
    if sys.platform == 'darwin' and subprocess.run(['open', '-a', 'Brave Browser', url], capture_output=True).returncode == 0: return
    webbrowser.open(url)


if __name__ == '__main__':
    if not (ROOT / 'data/tiles/index.json').exists(): sys.exit('Noch keine Kacheln gebaut. Bitte zuerst:  .venv/bin/python pipeline/build.py')
    try: srv = Server(('127.0.0.1', PORT), Handler)
    except OSError: sys.exit(f'Port {PORT} ist belegt. Anderen nehmen:  PORT=8124 python3 start.py')
    url = f'http://localhost:{PORT}/'; print('GTWAR läuft auf', url, ' (Beenden: Ctrl+C)')
    if '--no-open' not in sys.argv: threading.Timer(.4, show, [url]).start()
    try: srv.serve_forever()
    except KeyboardInterrupt: print('\nAdieu.')

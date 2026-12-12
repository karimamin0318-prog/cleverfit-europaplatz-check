"""Lokale Vorschau ohne echte Datenbank: python dev/serve.py  →  http://localhost:8767

Liefert die App aus und tauscht dabei nur in der ausgelieferten index.html das Supabase-Skript gegen
dev/mock-supabase.js (Daten im Browser-Speicher). Die Dateien im Repo bleiben unverändert.
Rollen: Standard ist ein Admin-Konto (lädt beim ersten Start die Start-Aufgaben hoch); Theke-Ansicht: ?rolle=theke
"""
import functools, http.server, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8767


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path.split("?")[0] in ("/", "/index.html"):
            with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
                html = f.read()
            html = re.sub(r'<script src="https://cdn\.jsdelivr\.net/npm/@supabase[^>]*></script>',
                          '<script src="dev/mock-supabase.js"></script>', html)
            html = html.replace("<title>", "<title>[Vorschau] ", 1)
            body = html.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


if __name__ == "__main__":
    handler = functools.partial(Handler, directory=ROOT)
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler) as srv:
        print(f"Vorschau läuft: http://localhost:{PORT}    ·  Theke-Konto: http://localhost:{PORT}/?rolle=theke")
        srv.serve_forever()

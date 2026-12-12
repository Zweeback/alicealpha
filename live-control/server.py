#!/usr/bin/env python3
"""BENTROPIE live control plane. No video ingestion or transcoding."""
import os, json, time, math, secrets, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class Studio:
    def __init__(self):
        self.modules={"map":False,"music":True,"chat":True,"status":True}
        self.track=None; self.gps=None; self.chat=[]; self.last=None
        self.scene="LIVE"; self.lock=threading.RLock()
    def update(self, d, now=None):
        if not isinstance(d,dict): raise ValueError("object required")
        with self.lock:
            if "gps" in d:
                g=d["gps"]
                if not isinstance(g,dict): raise ValueError("invalid gps")
                lat,lon=float(g["lat"]),float(g["lon"])
                if not math.isfinite(lat) or not math.isfinite(lon) or not -90<=lat<=90 or not -180<=lon<=180: raise ValueError("invalid gps")
                self.gps={"lat":lat,"lon":lon}
            if "modules" in d:
                for k,v in d["modules"].items():
                    if k in self.modules and isinstance(v,bool): self.modules[k]=v
                if not self.modules["map"]: self.gps=None
            if "track" in d:
                t=d["track"]
                self.track=None if t is None else {"title":str(t.get("title",""))[:160],"artist":str(t.get("artist",""))[:160]}
            if "chat" in d:
                c=d["chat"]; self.chat=(self.chat+[{"name":str(c.get("name",""))[:60],"text":str(c.get("text",""))[:300]}])[-30:]
            if d.get("clear_chat") is True: self.chat=[]
            if d.get("scene") in ("LIVE","BRB","OFFLINE"): self.scene=d["scene"]
            if d.get("heartbeat") is True: self.last=time.time() if now is None else now
    def public(self, now=None):
        with self.lock:
            n=time.time() if now is None else now
            connected=self.last is not None and 0<=n-self.last<=30
            gps=None
            if self.modules["map"] and self.gps and connected:
                gps={k:round(v,2) for k,v in self.gps.items()}
            return {"modules":dict(self.modules),"track":self.track if self.modules["music"] else None,
                    "gps":gps,"chat":list(self.chat) if self.modules["chat"] else [],
                    "connected":connected,"scene":self.scene}
studio=Studio()
TOKEN=os.environ.get("ADMIN_TOKEN","")
ROOT=Path(__file__).parent
class Handler(BaseHTTPRequestHandler):
    def send_data(self, status, data, kind="application/json"):
        raw=data if isinstance(data,bytes) else json.dumps(data).encode()
        self.send_response(status); self.send_header("Content-Type",kind); self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff"); self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Length",str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def do_GET(self):
        path=self.path.split("?")[0]
        if path in ("/","/overlay"):
            self.send_data(200,(ROOT/"studio.html").read_bytes(),"text/html; charset=utf-8")
        elif path=="/api/state": self.send_data(200,studio.public())
        elif path=="/health": self.send_data(200,{"ok":True,"control_plane":True,"admin_configured":bool(TOKEN),"video_relay":False})
        else: self.send_data(404,{"error":"not found"})
    def do_POST(self):
        if self.path!="/api/state": return self.send_data(404,{"error":"not found"})
        if not TOKEN or not secrets.compare_digest(self.headers.get("Authorization",""),"Bearer "+TOKEN):
            return self.send_data(401,{"error":"admin token required"})
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 0<n<=8192: raise ValueError("body size")
            studio.update(json.loads(self.rfile.read(n)))
            self.send_data(200,studio.public())
        except (ValueError,TypeError,KeyError,AttributeError,OverflowError): self.send_data(400,{"error":"invalid input"})
    def log_message(self, fmt,*args):
        # Do not log request content, keys or coordinates.
        pass
if __name__=="__main__":
    ThreadingHTTPServer(("0.0.0.0",int(os.environ.get("PORT","8080"))),Handler).serve_forever()

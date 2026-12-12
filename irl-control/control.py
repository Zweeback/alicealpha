import os, json, time, math, secrets, threading, hmac
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from collections import deque

class State:
    def __init__(self):
        self.lock=threading.RLock()
        self.title=""; self.artist=""; self.music_at=None
        self.map_enabled=False; self.privacy=False
        self.pending=deque(maxlen=240); self.location=None
        self.modules={"music":True,"map":False,"chat":False,"status":True}
        self.scene="live"; self.chat=deque(maxlen=10)
    def update(self,p,now=None):
        now=time.time() if now is None else now
        if not isinstance(p,dict): raise ValueError("JSON object required")
        allowed={"title","artist","map_enabled","privacy","lat","lon","modules","scene","message"}
        if set(p)-allowed: raise ValueError("unknown field")
        for k in ("title","artist","message"):
            if k in p and (not isinstance(p[k],str) or len(p[k])>240): raise ValueError(k)
        for k in ("map_enabled","privacy"):
            if k in p and type(p[k]) is not bool: raise ValueError(k)
        if "scene" in p and p["scene"] not in ("live","brb","offline"): raise ValueError("scene")
        if "modules" in p and (not isinstance(p["modules"],dict) or any(k not in self.modules or type(v) is not bool for k,v in p["modules"].items())): raise ValueError("modules")
        point=None
        if "lat" in p or "lon" in p:
            a,b=p.get("lat"),p.get("lon")
            if type(a) not in (int,float) or type(b) not in (int,float) or not math.isfinite(a) or not math.isfinite(b) or not -90<=a<=90 or not -180<=b<=180: raise ValueError("location")
            point=[round(a,2),round(b,2)]
        with self.lock:
            for k in ("title","artist","map_enabled","privacy","scene"):
                if k in p: setattr(self,k,p[k])
            if "title" in p or "artist" in p: self.music_at=now
            if "modules" in p: self.modules.update(p["modules"])
            if "map_enabled" in p: self.modules["map"]=self.map_enabled
            if self.privacy or not self.map_enabled or not self.modules["map"]:
                self.pending.clear(); self.location=None
            elif point is not None: self.pending.append((now+120,point))
            if "message" in p: self.chat.append(p["message"])
    def view(self,now=None):
        now=time.time() if now is None else now
        with self.lock:
            while self.pending and self.pending[0][0]<=now:
                self.location=self.pending.popleft()[1]
            return {"title":self.title,"artist":self.artist,"music_at":self.music_at,
                "location":None if self.privacy else self.location,
                "map_enabled":self.map_enabled,"privacy":self.privacy,
                "modules":dict(self.modules),"scene":self.scene,
                "chat":list(self.chat),"video":"not_connected"}
STATE=State()
ROOT=Path(__file__).resolve().parent
TOKEN=os.environ.get("IRL_ADMIN_TOKEN") or secrets.token_urlsafe(32)
OVERLAY_TOKEN=os.environ.get("IRL_OVERLAY_TOKEN") or secrets.token_urlsafe(32)
MEDIA_TOKEN=os.environ.get("IRL_MEDIA_TOKEN") or secrets.token_urlsafe(32)
class Handler(BaseHTTPRequestHandler):
    def log_message(self,fmt,*args): pass
    def send_data(self,status,data,ctype="application/json"):
        if isinstance(data,dict): data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status); self.send_header("Content-Type",ctype)
        self.send_header("Content-Length",str(len(data))); self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff"); self.send_header("Referrer-Policy","no-referrer")
        self.end_headers(); self.wfile.write(data)
    def authorized(self,key=TOKEN):
        return hmac.compare_digest(self.headers.get("Authorization","").encode("utf-8"),("Bearer "+key).encode("utf-8"))
    def do_GET(self):
        p=urlsplit(self.path).path
        if p=="/health": return self.send_data(200,{"ok":True,"video":"not_connected","version":"0.1.0"})
        if p in ("/","/overlay"): return self.send_data(200,(ROOT/"index.html").read_bytes(),"text/html; charset=utf-8")
        if p=="/api/keys":
            if not self.authorized(): return self.send_data(401,{"error":"unauthorized"})
            return self.send_data(200,{"overlay":OVERLAY_TOKEN,"media":MEDIA_TOKEN})
        if p=="/api/overlay":
            if not self.authorized(OVERLAY_TOKEN): return self.send_data(401,{"error":"unauthorized"})
            v=STATE.view(); return self.send_data(200,v)
        if p=="/api/state":
            if not self.authorized(): return self.send_data(401,{"error":"unauthorized"})
            return self.send_data(200,STATE.view())
        self.send_data(404,{"error":"not found"})
    def do_POST(self):
        path=urlsplit(self.path).path
        if path not in ("/api/state","/api/music"): return self.send_data(404,{"error":"not found"})
        if not self.authorized(MEDIA_TOKEN if path=="/api/music" else TOKEN): return self.send_data(401,{"error":"unauthorized"})
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 0<n<=8192: raise ValueError("body size")
            payload=json.loads(self.rfile.read(n))
            if path=="/api/music" and (not isinstance(payload,dict) or set(payload)-{"title","artist"}): raise ValueError("music only")
            STATE.update(payload)
            self.send_data(200,{"ok":True} if path=="/api/music" else STATE.view())
        except (ValueError,TypeError,UnicodeError): self.send_data(400,{"error":"invalid input"})
if __name__=="__main__":
    if not os.environ.get("IRL_ADMIN_TOKEN"): print("Temporary admin token (local console only): "+TOKEN,flush=True)
    ThreadingHTTPServer(("0.0.0.0",int(os.environ.get("PORT","8080"))),Handler).serve_forever()

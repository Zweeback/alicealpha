import sys, subprocess, time, json, os
from playwright.sync_api import sync_playwright
root, outdir = sys.argv[1], sys.argv[2]; url = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(outdir, exist_ok=True)
srv = None
if not url:
    srv = subprocess.Popen(["python3", "-m", "http.server", "8917"], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    url = "http://localhost:8917/nyx/"
shots = [("front", "shot=front"), ("34", "shot=34"), ("face_aa", "shot=face&expr=aa"), ("face_blink", "shot=face&blink=1"), ("face_happy", "shot=face&expr=happy"), ("face_ou", "shot=face&expr=ou")]
logs = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        for name, qs in shots:
            pg = b.new_page(viewport={"width": 1280, "height": 860})
            pg.on("console", lambda m: logs.append("console: " + m.text[:300])); pg.on("pageerror", lambda e: logs.append("err: " + str(e)))
            pg.goto(url + "?" + qs)
            pg.wait_for_function("document.title=='READY' || document.title=='ERROR'", timeout=240000)
            if pg.title() == "ERROR": print("ERROR", pg.inner_text("#info")); break
            pg.wait_for_timeout(1200)
            pg.screenshot(path=f"{outdir}/nyx_{name}.png"); print("ok", name)
            if name == "front":
                st = pg.evaluate("window.__stats"); json.dump(st, open(f"{outdir}/threevrm_load.json", "w"), indent=1)
                print(json.dumps([{k: (len(v) if isinstance(v, list) and k in ('humanBones',) else v) for k, v in s.items()} for s in st]))
            pg.close()
        b.close()
finally:
    if srv: srv.kill()
    open(f"{outdir}/browser_console.log", "w").write("\n".join(logs))
    print("\n".join(l for l in logs if "err" in l.lower())[:2000])

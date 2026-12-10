import sys, json, os
from playwright.sync_api import sync_playwright
out = sys.argv[1]; shots = sys.argv[2:] or ["group:shot=group", "A:shot=A&only=A", "B:shot=B&only=B", "C:shot=C&only=C"]
os.makedirs(out, exist_ok=True); logs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    for spec in shots:
        name, qs = spec.split(":", 1)
        pg = b.new_page(viewport={"width": 1280, "height": 860})
        pg.on("response", lambda r: logs.append(f"http {r.status} {r.url}") if r.status >= 400 else None); pg.on("console", lambda m: logs.append(f"{m.type}: {m.text[:300]}")); pg.on("pageerror", lambda e: logs.append("pageerror: " + str(e)))
        pg.goto(os.environ.get("NYX_URL", "http://localhost:8765/nyx-trio/") + "?clean=1&still=1&nolook=1&" + qs, timeout=120000)
        pg.wait_for_function("document.title=='READY' || document.title=='ERROR'", timeout=240000)
        if pg.title() == "ERROR": print("ERROR", name, pg.inner_text("#info")); continue
        pg.wait_for_timeout(2500)
        pg.screenshot(path=f"{out}/nyx_{name}.png"); print("ok", name)
        st = pg.evaluate("window.__stats"); json.dump(st, open(f"{out}/stats_{name}.json", "w"), indent=1)
        pg.close()
    b.close()
open(f"{out}/browser_console.log", "w").write("\n".join(logs))
print("\n".join(l for l in logs if "error" in l.lower() or "warn" in l.lower())[:3000])

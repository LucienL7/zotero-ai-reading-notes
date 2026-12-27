"""Build a stable update locally. --draft uploads only to a public, verified main."""
import argparse, hashlib, json, re, subprocess, sys, zipfile
from pathlib import Path

repo = "LucienL7/zotero-ai-reading-notes"
base = "https://github.com/" + repo + "/releases/"
root = Path(__file__).resolve().parent
args = argparse.ArgumentParser()
args.add_argument("--draft", action="store_true")
draft = args.parse_args().draft

def run(*cmd):
    return subprocess.check_output(cmd, cwd=root, text=True).strip()

manifest = json.loads((root/"addon/manifest.json").read_text("utf-8"))
v = manifest["version"]
tag = "v" + v
z = manifest["applications"]["zotero"]
if not re.fullmatch(r"\d+\.\d+\.\d+", v) or v != json.loads((root/"package.json").read_text("utf-8"))["version"]:
    sys.exit("Check version numbers")
out = root/"dist"
out.mkdir(exist_ok=True)
xpi = out/f"AI-Reading-Notes-{v}.xpi"
feed = out/"updates.json"
files = ["bootstrap.js","manifest.json","content/core.js","content/icon.svg",
         "content/workbench.css","content/workbench.js","content/workbench.xhtml"]
z["update_url"] = base+"latest/download/updates.json"
with zipfile.ZipFile(xpi,"w",zipfile.ZIP_DEFLATED) as archive:
    archive.write(root/"LICENSE", "LICENSE")
    for name in files:
        data = (root/"addon"/name).read_bytes()
        if name == "manifest.json":
            data = json.dumps(manifest, ensure_ascii=False).encode()
        archive.writestr(name,data)
with zipfile.ZipFile(xpi) as archive:
    if archive.testzip() or json.loads(archive.read("manifest.json")) != manifest:
        sys.exit("Invalid XPI")
entry = {"version":v,"update_link":base+"download/"+tag+"/"+xpi.name,
         "update_hash":"sha256:"+hashlib.sha256(xpi.read_bytes()).hexdigest(),
         "applications":{"zotero":{k:z[k] for k in ("strict_min_version","strict_max_version")}}}
feed.write_text(json.dumps({"addons":{z["id"]:{"updates":[entry]}}},indent=2)+"\n","utf-8")
print(entry)
if draft:
    if run("git","status","--porcelain") or run("gh","api","repos/"+repo,"--jq",".visibility")!="public":
        sys.exit("Requires clean checkout and public repository")
    sha = run("git","rev-parse","HEAD")
    if sha != run("gh","api","repos/"+repo+"/commits/main","--jq",".sha"):
        sys.exit("Local HEAD must match remote main")
    for test in sorted((root/"tests").glob("*.test.cjs")):
        subprocess.run(["node",str(test)],cwd=root,check=True)
    print(run("gh","release","create",tag,str(xpi),str(feed),"--repo",repo,
              "--target",sha,"--draft","--title",tag,"--generate-notes"))

import hashlib, json, subprocess, sys, unittest, zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]

class Packaging(unittest.TestCase):
    def test_feed(self):
        for script in ("build.py", "release.py"):
            subprocess.run([sys.executable, str(root/script)], check=True)
        manifest = json.loads((root/"addon/manifest.json").read_text("utf8"))
        z = manifest["applications"]["zotero"]
        v = manifest["version"]
        feed = json.loads((root/"dist/updates.json").read_text("utf8"))
        entry, = feed["addons"][z["id"]]["updates"]
        xpi = root/"dist"/f"AI-Reading-Notes-{v}.xpi"
        self.assertEqual(entry["version"],v)
        base = "https://github.com/LucienL7/zotero-ai-reading-notes/releases/"
        self.assertEqual(entry["update_link"],base+"download/v"+v+"/"+xpi.name)
        self.assertEqual(entry["update_hash"],"sha256:"+hashlib.sha256(xpi.read_bytes()).hexdigest())
        with zipfile.ZipFile(xpi) as pkg, zipfile.ZipFile(root/xpi.name) as local:
            self.assertEqual(pkg.read("LICENSE"),(root/"LICENSE").read_bytes())
            self.assertEqual(set(pkg.namelist()),set(local.namelist()))
            self.assertEqual(json.loads(local.read("manifest.json")),manifest)
            z["update_url"] = base+"latest/download/updates.json"
            self.assertEqual(json.loads(pkg.read("manifest.json")),manifest)
            for name in pkg.namelist():
                if name != "manifest.json":
                    self.assertEqual(pkg.read(name),local.read(name))

if __name__ == "__main__":
    unittest.main()

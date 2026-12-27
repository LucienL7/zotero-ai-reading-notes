from pathlib import Path
import json
import zipfile

root = Path(__file__).resolve().parent
addon = root / "addon"
manifest = json.loads((addon / "manifest.json").read_text("utf-8"))
zotero = manifest["applications"]["zotero"]
assert zotero["id"] and zotero["update_url"].startswith("https://") and zotero["strict_max_version"] == "11.*"
assert zotero["strict_min_version"] == "10.999"
out = root / f"AI-Reading-Notes-{manifest['version']}.xpi"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    z.write(root/"LICENSE", "LICENSE")
    for path in sorted(addon.rglob("*")):
        if path.is_file():
            z.write(path, path.relative_to(addon).as_posix())
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None
    assert {"manifest.json", "bootstrap.js", "content/core.js", "content/workbench.js", "content/workbench.xhtml", "content/icon.svg"} <= set(z.namelist())
print(out.name)

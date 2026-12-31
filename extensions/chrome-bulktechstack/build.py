"""Package an explicit allowlist. No npm install, network or remote code."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parent
cli = root.parents[1] / 'packages' / 'cli'
dist = root / 'dist'
files = {name: root / name for name in ('manifest.json', 'popup.html', 'popup.css', 'main.mjs', 'popup.mjs')}
for size in (16, 32, 48, 128):
    name = f'icons/{size}.png'
    files[name] = root / name
files['dns.mjs'] = cli / 'dns.mjs'
files['LICENSE-dns.txt'] = cli / 'LICENSE'

with ZipFile(root / 'bulktechstack.zip', 'w') as archive:
    for name, source in files.items():
        data = source.read_bytes()
        target = dist / name
        target.parent.mkdir(exist_ok=True, parents=True)
        target.write_bytes(data)
        archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
print(f'Built dist/ and bulktechstack.zip ({len(files)} files)')

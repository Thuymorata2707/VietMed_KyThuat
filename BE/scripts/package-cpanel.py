"""Build a web/API release without local configuration or user uploads."""
from pathlib import Path
from subprocess import run
from zipfile import ZipFile, ZIP_DEFLATED
from gzip import compress
import os

backend = Path(__file__).resolve().parents[1]
frontend = backend.parent / 'FE'
output = backend / 'build' / 'VietMed-cPanel.zip'
output.parent.mkdir(exist_ok=True)
run(['npm', 'run', 'build'], cwd=frontend, check=True,
    env={**os.environ, 'VITE_API_BASE_URL': '/api'})
run(['npm', 'run', 'build'], cwd=backend, check=True)
with ZipFile(output.with_suffix('.tmp'), 'w', compression=ZIP_DEFLATED) as archive:
    for filename in ['package.json', 'package-lock.json', 'prisma/schema.prisma']:
        archive.write(backend / filename, filename)
    for source in sorted((backend / 'dist').rglob('*.js')):
        archive.write(source, source.relative_to(backend))
    for source in sorted((frontend / 'dist').rglob('*')):
        if source.is_file() and source.suffix in {'.html', '.js', '.css', '.woff2', '.woff', '.png', '.svg', '.ico', '.webp'}:
            target = Path('public') / source.relative_to(frontend / 'dist')
            archive.write(source, target)
            if target.parent == Path('public/assets') and source.suffix in {'.js', '.css'} and source.stat().st_size >= 1024:
                archive.writestr(str(target) + '.gz', compress(source.read_bytes(), mtime=0))
    for required in ['public/index.html', 'dist/main.js']:
        archive.getinfo(required)
output.with_suffix('.tmp').replace(output)
print(output)

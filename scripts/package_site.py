"""Prepare a self-contained Pages artifact with the same ZIP visitors can verify locally."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
from zipfile import ZipFile
import package_source
import site_model
import build_web

root = Path(__file__).resolve().parents[1]
dist = root / "dist"

def check_sources(files):
    atlas = json.loads(files['src/atlas_structures.json'])
    upstream = json.loads(files['src/structure_sources.json'])
    if not all(re.fullmatch('[a-f0-9]{64}', row['sha256']) for row in upstream.values()):
        raise ValueError("Upstream release metadata incomplete")
    if not all(re.fullmatch(r'(CCD:[A-Z0-9]+|CHEBI:[0-9]+)', row['source']) for row in atlas.values()):
        raise ValueError("Every drug needs a source ID")
    if files['site/assets/model.js'].decode() != site_model.emit():
        raise ValueError("Refresh the website model with python scripts/site_model.py")
    if 'id="drug-count">'+str(len(atlas))+'</strong>' not in files['site/index.html'].decode():
        raise ValueError("Update drug count for the website")
    for name, body in files.items():
        if name.endswith(('.py','.js','.html','.md','.sh','.json','.swift','.mjs','.yml','.tsv','.css')):
            if re.search(rb'(?<![A-Za-z0-9./_-])/(?:Users|home)/[\w.-]+/|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{30,}',body):
                raise ValueError("Check local paths or credentials in " + name)
        if name.startswith('site/') and name.endswith('.html'):
            for link in re.findall(r'(?:src|href)="([^"]+)"',body.decode()):
                if link.startswith(('https://','#','../dist/')):
                    continue
                if link.split('#')[0]=='app/index.html':
                    continue
                if 'site/'+link.split('#')[0] not in files:
                    raise ValueError("Missing site asset: "+link)
    return len(atlas)

def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('--repository',help='Optional GitHub owner/repository for the live navigation link')
    args=cli.parse_args()
    if args.repository and not re.fullmatch(r'[a-zA-Z0-9-]+/[a-zA-Z0-9-][a-zA-Z0-9_.-]*',args.repository):
        cli.error('Provide owner/repository')
    sources=package_source.read_sources()
    count=check_sources(sources)
    package_source.main()
    version=sources['VERSION'].decode().strip()
    name=f'{package_source.PREFIX}-{version}-source.zip'
    with tempfile.TemporaryDirectory(dir=dist) as temp:
        site=Path(temp)
        # Only files in the source manifest can reach Pages.
        for path,data in sources.items():
            if not path.startswith('site/'):
                continue
            destination=site/path[5:]
            destination.parent.mkdir(parents=True,exist_ok=True)
            if path=='site/index.html':
                html=data.decode()
                if '../dist/'+name not in html or html.count('../dist/')!=2:
                    raise ValueError("Check both download links")
                html=html.replace('../dist/','downloads/')
                digest=hashlib.sha256((dist/name).read_bytes()).hexdigest()
                html=html.replace('class="sum"', f'class="sum" data-sha256="{digest}"')
                if args.repository:
                    html=html.replace('href="#get" id="repository"',f'href="https://github.com/{args.repository}" id="repository"')
                data=html.encode()
            destination.write_bytes(data)
        build_web.build(site/'app',sources,fresh=True)
        for link in re.findall(r'(?:src|href)="([^"#]+)"',(site/'app'/'index.html').read_text()):
            if not (site/'app'/link).is_file():
                raise ValueError('Missing browser asset: '+link)
        downloads=site/'downloads'
        downloads.mkdir()
        for filename in (name,name+'.sha256'):
            shutil.copyfile(dist/filename,downloads/filename)
        (site/'.nojekyll').touch()
        # Replace the generated Pages artifact. Refuse an unrelated directory.
        target=dist/'website'
        if target.is_symlink() or (target.exists() and not (target/'.nojekyll').is_file()):
            raise ValueError('Unexpected website destination')
        if target.exists():
            shutil.rmtree(target)
        site.rename(target)
    sitezip=dist/f'AIDD-Handbook-Website-{version}.zip'
    with ZipFile(sitezip,'w') as z:
        for p in sorted(target.rglob('*')):
            if p.is_file():
                item=package_source.ZipInfo(p.relative_to(target).as_posix())
                item.external_attr=0o100644<<16
                z.writestr(item,p.read_bytes(),compress_type=package_source.ZIP_DEFLATED,compresslevel=9)
    with ZipFile(sitezip) as z:
        if z.testzip() or z.read('downloads/'+name)!=(dist/name).read_bytes():
            raise ValueError('Website archive mismatch')
    digest=hashlib.sha256(sitezip.read_bytes()).hexdigest()
    sitezip.with_suffix('.zip.sha256').write_text(f'{digest}  {sitezip.name}\n')
    print(f'{count} drug structures. Verified dist/website/index.html and {sitezip.name}')

if __name__=='__main__':
    main()

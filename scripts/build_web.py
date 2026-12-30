"""Create the static browser app using the public handbook's own UI and datasets."""
import gzip
from pathlib import Path
import json
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'src'
BUNDLE=ROOT/'build'/'AIDDHandbook.app'/'Contents'/'Resources'


def chemistry(fresh=False):
    # Reuse a fresh desktop build if available. A website-only build needs
    # the Python dependencies and Swift for the same pinyin transliteration.
    cache=BUNDLE/'chemistry.js'
    inputs=[p for p in SOURCE.iterdir() if p.suffix in ('.gz','.py','.json','.tsv')]
    modified=max(p.stat().st_mtime for p in inputs)
    if fresh or not cache.exists() or cache.stat().st_mtime < modified:
        cache=ROOT/'build'/'browser-data'/'chemistry.js'
        if fresh or not cache.exists() or cache.stat().st_mtime<modified:
            cache.parent.mkdir(exist_ok=True,parents=True)
            subprocess.run([sys.executable,'-B','prepare.py',str(cache)],cwd=SOURCE,check=True)
    text=cache.read_text(encoding='utf8')
    data=json.loads(text.removeprefix('const chemistry=').strip().removesuffix(';'))
    atlas=json.loads((SOURCE/'atlas_structures.json').read_text())
    if {r['key']:r['inchikey'] for r in atlas.values()}!={key:v['inchikey'] for key,v in data['atlas'].items()}:
        raise ValueError('Rebuild chemistry from the public structure table')
    return data


def script_obj(name,data):
    return name+'='+json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)+';\n'


def replace_once(text,a,b):
    if text.count(a)!=1:
        raise ValueError(f'Check browser compatibility hook: {a}')
    return text.replace(a,b)


def build(out,files,*,fresh=False):
    out.mkdir(parents=True,exist_ok=True)
    def read(name):
        return files[name].decode('utf8')
    html=read('src/index.html')
    # Read only the scripts and styles explicitly referenced by the Mac UI.
    for path in re.findall(r'(?:href|src)="([a-zA-Z0-9-]+\.(?:css|js))"',html):
        if path=='chemistry.js':continue
        body=read('src/'+path)
        if path=='desk.js':
            body=replace_once(body,'window.webkit?.messageHandlers?.desk?.postMessage({topic,value});','window.onlineApp?.receive(topic,value);')
            body=replace_once(body,"    emit('copy',records[ds.copy].smiles);","    return window.onlineApp.copy(records[ds.copy].smiles,'已复制 SMILES');")
            body=re.sub(r"    const b=\$\('\[data-copy\]'\);.*?\n    return;\n",'',body)
            body=body.replace('e.metaKey','(e.metaKey||e.ctrlKey)')
        if path=='browse.js':
            body=replace_once(body,"e.metaKey&&e.key==='['","(e.metaKey||e.ctrlKey)&&e.key==='['")
            body=replace_once(body,'if(trail.length>40)trail.shift();',
                'window.onlineApp?.rememberView(trail.at(-1));\n  if(trail.length>40)trail.shift();')
            body=replace_once(body,'const t=trail.pop();if(!t)return;',
                'const t=trail.pop();if(t?.webDesk||!t)return window.onlineApp?.returnToList(t);')
        if path=='drugIndex.js':
            body=replace_once(body,"    const host=$('.recentHost');",
                "    window.onlineApp?.forgetDrug(ds.forget);\n    const host=$('.recentHost');")
        if path=='ball.js':
            body=replace_once(body,'      this.refresh=draw;',"""      this.exportFrame=()=>{
        const previous=canvas.toDataURL;
        this.outputScale=true;
        try{paint();return previous.call(canvas,'image/png')}
        finally{this.outputScale=false;paint()}
      };
      this.refresh=draw;""")
            body=replace_once(body,'const density=Math.min(isFull()', 'const density=this.outputScale?Math.min(4,3400/rect.width,3000/rect.height):Math.min(isFull()')
        (out/path).write_text(body,encoding='utf8')
    data=chemistry(fresh)
    # Keep the relatively large aligned diagrams out of the first page load.
    scaffolds=data['scaffolds']
    data['scaffolds']=[]
    (out/'chemistry.js').write_text(script_obj('const chemistry',data),encoding='utf8')
    (out/'aligned.js').write_text(script_obj('chemistry.scaffolds',scaffolds),encoding='utf8')
    traces=json.loads(gzip.decompress(files['src/protein_traces.json.gz']))
    if set(traces)!={m['pid'] for group in data['pockets'].values() for m in group['models']}:
        raise ValueError('Pocket data and protein traces disagree')
    (out/'traces').mkdir(exist_ok=True)
    for pid,parts in traces.items():
        if not re.fullmatch('[0-9A-Z]{4}',pid):raise ValueError('Invalid PDB ID')
        payload=json.dumps(parts,separators=(',',':'),allow_nan=False)
        (out/'traces'/f'{pid}.js').write_text(f'window.receiveTrace("{pid}",{payload});\n')
    for name,body in files.items():
        if not name.startswith('online/') or name=='online/toolbar.html' or name.endswith(('.mjs','.md')):continue
        dest=out/name[7:]
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(body)
    for notice in ['LICENSE','DATA_SOURCES.md','THIRD_PARTY_NOTICES.md','docs/chemistry-sources.md']:
        body=files[notice]
        if notice=='THIRD_PARTY_NOTICES.md':
            body=body.replace(b'(online/structure/',b'(structure/').replace(b'(docs/chemistry-sources.md)',b'(chemistry-sources.md)')
        (out/Path(notice).name).write_bytes(body)
    css=['shell.css','finder.css','reader.css','structure/search.css']
    scripts=['finder.js','reader.js','structure/search.js','exports.js','shell.js']
    for asset in [*css,*scripts,'structure/engine.js','structure/vendor/RDKit_minimal.js',
                  'structure/vendor/wasm.js','structure/LICENSE.rdkit.txt']:
        if not (out/asset).is_file():
            raise ValueError('Incomplete online app: '+asset)
    extra='\n'.join('<link rel="stylesheet" href="'+name+'">' for name in css)
    extra+='\n<link rel="icon" href="../assets/icon.svg">\n<meta name="referrer" content="no-referrer">'
    html=replace_once(html,'</head>',extra+'\n</head>')
    html=replace_once(html,"script-src 'self'; img-src data:; connect-src 'none'", "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'")
    html=replace_once(html,'<body class="desktop">','<body class="desktop web-startup">\n'+read('online/toolbar.html'))
    html=html.replace('按住 ⌘','按住 Ctrl / ⌘')
    extra='<script src="../assets/model.js"></script>\n'+'\n'.join('<script src="'+name+'"></script>' for name in scripts)
    html=replace_once(html,'</body>',extra+'\n</body>')
    (out/'index.html').write_text(html,encoding='utf8')
    print('Online reader:',len(data['atlas']),'drugs,',len(traces),'PDB entries,',len(scaffolds),'alignments')


if __name__=='__main__':
    import package_source
    files=package_source.read_sources()
    build(ROOT/'site'/'app',files)

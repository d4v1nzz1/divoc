"""Build portable HTML training manuals; all screenshots are embedded."""
from pathlib import Path
import base64
import hashlib
import html
import json
import re
import struct

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
PUBLIC = ROOT / 'apps/divoc-ops/public/manuales'
reference = (PUBLIC / 'flujo-del-dinero.v1.html').read_text(encoding='utf-8')
style = (DOCS / 'recursos/manuales-operativos/manual-legacy.css').read_text(encoding='utf-8')
script = re.search(r'<script>(.*?)</script>', reference, re.S).group(1)
dialog = reference[reference.index('<dialog '):reference.index('<script>')]
MANUALS = [
    ('Operacion diaria y despacho', 'operacion-diaria-y-despacho', 'Operación diaria y despacho', 'https://ops.cdivoc.com/centro-control'),
    ('Solicitudes cotizaciones y reservaciones', 'solicitudes-cotizaciones-y-reservaciones', 'Solicitudes, cotizaciones y reservaciones', 'https://ops.cdivoc.com/solicitudes'),
    ('Trabajo del conductor', 'trabajo-del-conductor', 'Trabajo del conductor', 'https://conductores.cdivoc.com/'),
    ('Servicios especiales y correcciones operativas', 'servicios-especiales-y-correcciones-operativas', 'Servicios especiales y correcciones operativas', 'https://ops.cdivoc.com/reservaciones'),
    ('Flotilla y patrimonio', 'flotilla-y-patrimonio', 'Flotilla y patrimonio', 'https://ops.cdivoc.com/flotilla'),
    ('Clientes pasajeros y autoservicio', 'clientes-pasajeros-y-autoservicio', 'Clientes, pasajeros y autoservicio', 'https://ops.cdivoc.com/clientes'),
]
ADMIN_MANUALS = [
    ('Administracion talento y permisos', 'administracion-talento-y-permisos', 'Administración, talento y permisos', 'https://ops.cdivoc.com/'),
    ('Reportes y control administrativo', 'reportes-y-control-administrativo', 'Reportes y control administrativo', 'https://ops.cdivoc.com/reportes'),
]
PRIVATE = ROOT / 'apps/divoc-api/private/manuals'
PRIVATE.mkdir(parents=True, exist_ok=True)

def inline(value):
    value = html.escape(' '.join(value.split()))
    value = re.sub(r'\*\*(.*?)\*\*', r'<strong>\1</strong>', value)
    return re.sub(r'\[([^\]]+)\]\((https://[^)]+)\)', r'<a href="\2" target="_blank" rel="noopener noreferrer">\1</a>', value)

def blocks(text, figures):
    rendered = []
    for block in re.split(r'\n\s*\n', text.strip()):
        image = re.fullmatch(r'!\[(.*?)\]\((.*?)\)', block.strip())
        if image:
            alt, relative = image.groups()
            source = DOCS / relative
            data = source.read_bytes()
            figures.append({'source': relative, 'alt': alt, 'sha256': hashlib.sha256(data).hexdigest()})
            uri = 'data:image/png;base64,' + base64.b64encode(data).decode()
            caption = html.escape(alt)
            rendered.append(f'<figure><div class="figure-heading"><span class="figure-no">CAPTURA {len(figures):02}</span><h3>{caption}</h3></div><button type="button" class="zoom" aria-label="Ampliar captura: {caption}"><img src="{uri}" alt="{caption}" loading="lazy" decoding="async"><span class="zoom-hint">Ampliar captura ↗</span></button><figcaption>Interfaz real con datos ficticios. Pulsa la captura para ampliarla.</figcaption></figure>')
        elif block.startswith('|'):
            rows = [[inline(cell.strip()) for cell in row.strip().strip('|').split('|')] for row in block.splitlines() if not re.fullmatch(r'[|\s:\-]+', row)]
            rendered.append('<div class="table-wrap"><table><thead><tr>' + ''.join('<th scope="col">' + cell + '</th>' for cell in rows[0]) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join('<td>' + cell + '</td>' for cell in row) + '</tr>' for row in rows[1:]) + '</tbody></table></div>')
        elif re.match(r'\d+\. ', block):
            rendered.append('<ol class="steps">' + ''.join('<li>' + inline(item) + '</li>' for item in re.split(r'(?m)^\d+\. ', block)[1:]) + '</ol>')
        elif block.startswith('- '):
            rendered.append('<ul class="checklist">' + ''.join('<li>' + inline(item) + '</li>' for item in re.split(r'(?m)^- ', block)[1:]) + '</ul>')
        else:
            css = ' class="notice"' if block.startswith(('**Resultado esperado:', '**Propinas:', '**Antes de empezar:')) else ''
            rendered.append('<p' + css + '>' + inline(block) + '</p>')
    return '\n'.join(rendered)

manifest = []
for filename, slug, name, app in MANUALS + ADMIN_MANUALS:
    source = DOCS / f'Manual de Usuario - {filename}.md'
    text = source.read_text(encoding='utf-8')
    intro, *parts = re.split(r'(?m)^## ', text)
    intro = intro.split('\n', 1)[1]
    figures, sections, links = [], [], []
    for number, part in enumerate(parts, 1):
        heading, body = part.split('\n', 1)
        heading = re.sub(r'^\d+\.\s*', '', heading)
        links.append(f'<a href="#paso-{number}"><span>{number:02}</span>{html.escape(heading)}</a>')
        sections.append(f'<section id="paso-{number}" class="chapter"><header class="chapter-heading"><span class="chapter-no">{number:02}</span><h2>{html.escape(heading)}</h2></header><div class="instructions">{blocks(body, figures)}</div><a class="back" href="#inicio">Volver al inicio ↑</a></section>')
    infographic = ''
    infographic_style = ''
    manual_style = style
    visual_flows = {'solicitudes-cotizaciones-y-reservaciones': 'flujo-reservaciones', 'operacion-diaria-y-despacho': 'flujo-operacion', 'trabajo-del-conductor': 'flujo-conductor'}
    if slug in visual_flows:
        # Embed current OPS tokens so downloads stay portable and palette
        # changes retain the same source of truth as the application.
        token_css = []
        for source_file, group in [('primitives.ts', 'brand'), ('primitives.ts', 'neutral'), ('semantic.ts', 'lightStatus')]:
            tokens = (ROOT / 'packages/ui-tokens/src' / source_file).read_text(encoding='utf-8')
            values = re.search(r'export const ' + group + r' = \{(.*?)\} as const', tokens, re.S).group(1)
            token_css.extend(f'--{group}-{key}:{value};' for key, value in re.findall(r"(\w+):\s*'(#[0-9a-fA-F]+)'", values))
        manual_style = ':root{' + ''.join(token_css) + '}\n' + (ROOT / 'apps/divoc-ops/src/components/learning/manual-divoc.css').read_text(encoding='utf-8')
        infographic_file = visual_flows[slug] + '.html'
        infographic = (DOCS / 'recursos/manuales-operativos' / infographic_file).read_text(encoding='utf-8')
        infographic_style = (DOCS / 'recursos/manuales-operativos/flujo-reservaciones.css').read_text(encoding='utf-8')
        if slug != 'solicitudes-cotizaciones-y-reservaciones':
            infographic_style += (DOCS / 'recursos/manuales-operativos' / (visual_flows[slug] + '.css')).read_text(encoding='utf-8')
        links.insert(0, '<a href="#mapa-del-proceso"><span>↳</span>Mapa del proceso · roles y controles</a>')
    title = f'Manual de Usuario - {name} · DIVOC'
    document = f'''<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Guía práctica ilustrada de DIVOC: {html.escape(name)}."><title>{html.escape(title)}</title><style>{manual_style}
.zoom img{{max-height:760px;object-fit:contain}}.dialog-image{{width:auto;max-width:100%;margin:auto}}p,li,td{{overflow-wrap:anywhere}}@media print{{.zoom img{{max-height:155mm}}}}
{infographic_style}</style></head><body><a class="skip" href="#contenido">Ir al contenido</a>
<header class="hero" id="inicio"><p class="eyebrow">DIVOC · Centro de Aprendizaje</p><h1>Manual de Usuario<br>{html.escape(name)}</h1><p class="lead">Pasos concretos, capturas de la interfaz y un caso práctico para completar tu trabajo con claridad.</p><div class="hero-meta"><span>{len(parts)} pasos</span><span>{len(figures)} capturas ampliables</span><span>Edición · 5 oct 2026</span></div><div class="tools"><button type="button" id="print">Imprimir / Guardar como PDF</button><a class="secondary" href="{app}" target="_blank" rel="noopener noreferrer">Abrir DIVOC ↗</a></div></header>
<div class="layout"><aside class="sidebar"><details open><summary>Índice del manual</summary><nav aria-label="Capítulos">{''.join(links)}</nav></details><p class="tip">Puedes leer este archivo sin conexión. Las capturas son ejemplos; no realizan acciones en DIVOC.</p></aside><main id="contenido"><section class="intro"><h2>Antes de comenzar</h2>{blocks(intro, [])}</section>{infographic}{''.join(sections)}</main></div>
<footer class="footer"><strong>DIVOC · {html.escape(name)}</strong><br>Capturas reales con datos ficticios de capacitación. Las acciones de ejemplo se aislaron de la API; no se crearon viajes, cotizaciones, cobros o asignaciones reales para esta guía.</footer>{dialog}<script>{script}</script></body></html>'''
    if infographic:
        # Reserve image space so links from the process map do not shift while
        # the existing lazy-loaded screenshots decode below it.
        def image_dimensions(match):
            width, height = struct.unpack('>II', base64.b64decode(match.group(1))[16:24])
            return f'<img width="{width}" height="{height}" src="data:image/png;base64,{match.group(1)}"'
        document = re.sub(r'<img src="data:image/png;base64,([^"]+)"', image_dimensions, document)
    admin_only = any(slug == item[1] for item in ADMIN_MANUALS)
    public = (PRIVATE if admin_only else PUBLIC) / f'{slug}.v1.html'
    public.write_text(document, encoding='utf-8', newline='\n')
    (DOCS / f'Manual de Usuario - {filename}.html').write_text(document, encoding='utf-8', newline='\n')
    manifest.append({'slug': slug, 'title': title, 'chapters': len(parts), 'screenshots': len(figures), 'bytes': public.stat().st_size, 'sha256': hashlib.sha256(public.read_bytes()).hexdigest(), 'figures': figures})
destination = DOCS / 'recursos/manuales-operativos/manuales.json'
destination.write_text(json.dumps(manifest[:len(MANUALS)], ensure_ascii=False, indent=2), encoding='utf-8')
destination = DOCS / 'recursos/manuales-admin/manuales.json'
destination.write_text(json.dumps(manifest[len(MANUALS):], ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps([{key: item[key] for key in ('slug', 'chapters', 'screenshots', 'bytes')} for item in manifest], ensure_ascii=True))

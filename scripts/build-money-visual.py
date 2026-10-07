"""Restyle the illustrated money manual, preserving its 15 embedded captures.

Idempotent: the published HTML is also the maintained illustrated source.
The operational builder uses the frozen legacy theme, not this manual's theme.
"""
from pathlib import Path
import base64
import hashlib
import json
import re
import struct

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'docs/recursos/manuales-operativos'
PUBLIC = ROOT / 'apps/divoc-ops/public/manuales/flujo-del-dinero.v1.html'
document = PUBLIC.read_text(encoding='utf-8')
assert document.count('class="zoom"') == 15
tokens = []
for filename, group in [('primitives.ts', 'brand'), ('primitives.ts', 'neutral'), ('semantic.ts', 'lightStatus')]:
    source = (ROOT / 'packages/ui-tokens/src' / filename).read_text(encoding='utf-8')
    values = re.search(r'export const ' + group + r' = \{(.*?)\} as const', source, re.S).group(1)
    tokens.extend(f'--{group}-{key}:{value};' for key, value in re.findall(r"(\w+):\s*'(#[0-9a-fA-F]+)'", values))
style = (ASSETS / 'manual-legacy.css').read_text(encoding='utf-8')
style += ':root{' + ''.join(tokens) + '}\n'
style += (ROOT / 'apps/divoc-ops/src/components/learning/manual-divoc.css').read_text(encoding='utf-8')
style += (ASSETS / 'flujo-reservaciones.css').read_text(encoding='utf-8')
style += (ASSETS / 'flujo-dinero.css').read_text(encoding='utf-8')
document = re.sub(r'<style>.*?</style>', lambda _: '<style>' + style + '</style>', document, count=1, flags=re.S)
document = re.sub(r'<!-- money-visual:start -->.*?<!-- money-visual:end -->', '', document, flags=re.S)
infographic = (ASSETS / 'flujo-dinero.html').read_text(encoding='utf-8')
document = document.replace('<section id="paso-1"', '<!-- money-visual:start -->' + infographic + '<!-- money-visual:end --><section id="paso-1"', 1)
document = re.sub(r'<a href="#mapa-del-proceso">.*?</a>', '', document)
document = document.replace('<nav aria-label="Capítulos">', '<nav aria-label="Capítulos"><a href="#mapa-del-proceso"><span>↳</span>Mapa del proceso · roles y controles</a>', 1)
document = document.replace('Cuando exista el CFDI, registra sus datos y evidencia mediante el editor.', 'Cuando exista el CFDI, registra sus datos. Guarda y abre el detalle para adjuntar PDF y XML; verifica los archivos y su disponibilidad para el cliente cuando el documento esté emitido.')

def dimensions(match):
    width, height = struct.unpack('>II', base64.b64decode(match.group(1))[16:24])
    return f'<img width="{width}" height="{height}" src="data:image/png;base64,{match.group(1)}"'
document = re.sub(r'<img src="data:image/png;base64,([^"]+)"', dimensions, document)
PUBLIC.write_text(document, encoding='utf-8', newline='\n')
(ROOT / 'docs/Manual de Usuario - Flujo del dinero.html').write_text(document, encoding='utf-8', newline='\n')
(ASSETS / 'flujo-dinero-visual.json').write_text(json.dumps({'slug': 'flujo-del-dinero', 'controls': 6, 'chapters': 12, 'screenshots': 15, 'sha256': hashlib.sha256(PUBLIC.read_bytes()).hexdigest()}, indent=2), encoding='utf-8')
print('Money visual updated; 15 screenshots retained.')

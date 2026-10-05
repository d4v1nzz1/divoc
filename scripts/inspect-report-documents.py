"""Read generated PDFs independently of PDFKit and check full text and page bounds."""
from pathlib import Path
import json,re,sys
import pymupdf
root=Path(sys.argv[1] if len(sys.argv)>1 else '.logs/report-documents')
reports=[]
for name in ('ingresos','financiero','ancho','largo','vacio','multipagina'):
    doc=pymupdf.open(root/(name+'.pdf'))
    texts=[p.get_text() for p in doc]
    compact=re.sub(r'\s+','', ''.join(texts))
    assert all('DIVOC' in t and 'Página' in t for t in texts),(name,'missing page identity')
    assert all(t.count('Página')==1 for t in texts),(name,'extra footer')
    for i,p in enumerate(doc):
        assert re.search(rf'Página\s+{i+1}\s+de\s+{len(doc)}',texts[i]),(name,'page count')
        for x0,y0,x1,y1,word,*_ in p.get_text('words'):
            assert x0>=29 and x1<=p.rect.width-29 and y0>=15 and y1<=p.rect.height-15,(name,i,word,(x0,y0,x1,y1))
    if name=='ancho':
        for n in range(1,26):assert f'VALOR-COLUMNA-{n:02}' in compact,(name,n)
    if name=='largo':
        assert 'INICIO-CONTENIDO' in compact and 'FIN-CONTENIDO' in compact and 'ULTIMO-REGISTRO' in compact
        for n in range(1500):assert f'dato{n}' in compact,(name,n)
    if name=='multipagina':
        for n in range(1,121):assert f'RSV-{n:04}' in compact,(name,n)
    if name=='vacio':assert 'Sinregistrosparalosfiltrosseleccionados.' in compact
    doc[0].get_pixmap(matrix=pymupdf.Matrix(1.5,1.5)).save(root/(name+'-preview.png'))
    if len(doc)>1:doc[-1].get_pixmap(matrix=pymupdf.Matrix(1.5,1.5)).save(root/(name+'-last.png'))
    reports.append({'sample':name,'pages':len(doc),'pageBounds':True,'completeText':True})
(root/'inspection.json').write_text(json.dumps(reports,indent=2),encoding='utf-8')
print(json.dumps(reports))

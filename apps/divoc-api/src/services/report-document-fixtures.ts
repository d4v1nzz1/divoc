// Synthetic examples for regression/visual review; not used by request handlers.
import type { ExportDataset, ExportRow } from './export-renderer'
export function reportDocumentFixtures(): Record<string, ExportDataset> {
  const report: ExportDataset = { title: 'Servicios e ingresos', filename: 'ejemplo-servicios', filters: { from: '2026-10-01', to: '2026-10-05', dateBasis: 'completed' }, summary: { Servicios: 2, Ingresos: 2320, IVA: 320 }, sheets: [
    { name: 'Servicios', rows: [1,2].map(i=>({Folio:`RSV-EJEMPLO-0${i}`,Fecha:new Date('2026-10-05T16:00:00Z'),Cliente:'Empresa de ejemplo',Chofer:'Carlos Ejemplo',Origen:'Hotel de ejemplo',Destino:'Aeropuerto CJS',Tarifa:1000,Propina:0,Servicio:0,FdH:0,IVA:160,Total:1160,Método:'transfer',Cobrado:null})) },
    { name: 'Por chofer', rows: [{ Chofer:'Carlos Ejemplo',Servicios:2,Ingresos:2320 }] },
  ] }
  const wideRow: ExportRow = { Folio:'CONTROL-FILA-1' }
  for(let i=1;i<=25;i++)wideRow[`Campo ${i}`]=`VALOR-COLUMNA-${String(i).padStart(2,'0')}`
  return {
    ingresos:report,
    financiero:{...report,title:'Estado de resultados',summary:{'Utilidad neta':1320},sheets:[{name:'Estado de resultados',rows:[{Concepto:'Ingresos por servicios',Valor:2320},{Concepto:'Combustible',Valor:1000},{Concepto:'Utilidad neta',Valor:1320}]}]},
    ancho:{...report,title:'Reporte ancho de verificación',sheets:[{name:'Detalle completo',rows:[wideRow]}]},
    largo:{...report,title:'Bitácora del servicio · Ejemplo',summary:{Servicio:'SRV-EJEMPLO'},sheets:[{name:'Eventos',rows:[{Folio:'RSV-LARGO',Detalle:'INICIO-CONTENIDO '+Array.from({length:1500},(_,i)=>`dato${i}`).join(' ')+' FIN-CONTENIDO',Monto:0},{Folio:'RSV-ULTIMO',Detalle:'ULTIMO-REGISTRO',Monto:10}]}]},
    vacio:{...report,title:'Patrimonial',summary:{Intervenciones:0},sheets:[{name:'Intervenciones',rows:[]}]},
    multipagina:{...report,title:'Viajes',sheets:[{name:'Viajes del periodo',rows:Array.from({length:120},(_,i)=>({Folio:`RSV-${String(i+1).padStart(4,'0')}`,Pasajero:'Ana Ejemplo',Origen:'Hotel de ejemplo',Destino:'Aeropuerto CJS',Total:1160}))}]},
  }
}

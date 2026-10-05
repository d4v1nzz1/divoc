import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderPdf, renderXlsx } from '../apps/divoc-api/src/services/export-renderer'
import { reportDocumentFixtures } from '../apps/divoc-api/src/services/report-document-fixtures'

async function main() {
  const out = resolve(process.argv[2] || '.logs/report-documents')
  mkdirSync(out,{recursive:true})
  for(const [name,data] of Object.entries(reportDocumentFixtures())) {
    writeFileSync(resolve(out,name+'.pdf'),await renderPdf(data))
    writeFileSync(resolve(out,name+'.xlsx'),await renderXlsx(data))
    console.log(name+' PDF/XLSX generated')
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})

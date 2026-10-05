param([string]$OutputDirectory = '.logs/report-documents')
$ErrorActionPreference = 'Stop'
$reportDirectory = (Resolve-Path -LiteralPath $OutputDirectory).Path
$reportExcel = New-Object -ComObject Excel.Application
$reportExcel.Visible = $false
$reportExcel.DisplayAlerts = $false
$reportExcel.AutomationSecurity = 3
try {
  foreach ($reportName in @('financiero', 'ingresos', 'vacio')) {
    $reportBook = $reportExcel.Workbooks.Open((Join-Path $reportDirectory "$reportName.xlsx"), 0, $true)
    try {
      $reportBook.ExportAsFixedFormat(0, (Join-Path $reportDirectory "$reportName-excel.pdf"))
      Write-Output "$reportName opened and exported by Excel"
    } finally { $reportBook.Close($false); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($reportBook) }
  }
} finally {
  $reportExcel.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($reportExcel)
}

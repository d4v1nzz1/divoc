$ErrorActionPreference = 'Stop'

$workspace = 'C:\Users\dangu\OneDrive\Desktop\divoc-kickoff'
$sourcePath = Join-Path $workspace 'deliverables\reporte-semanal-2026-05-18-al-2026-05-22.md'
$outputDir = Join-Path $workspace 'deliverables'
$docxPath = Join-Path $outputDir 'Reporte_Semanal_DIVOC_2026-05-18_al_2026-05-22.docx'
$pdfPath = Join-Path $outputDir 'Reporte_Semanal_DIVOC_2026-05-18_al_2026-05-22.pdf'

$wdExportFormatPDF = 17
$wdCollapseEnd = 0
$wdPageBreak = 7
$wdColorGray15 = 14277081
$wdBorderSingle = 1
$wdLineStyleSingle = 1
$wdLineWidth075pt = 6
$wdAutoFitWindow = 2

function Set-RangeFont {
  param(
    $Range,
    [string]$Name,
    [int]$Size,
    [int]$Color,
    [bool]$Bold = $false,
    [bool]$Italic = $false
  )

  $Range.Font.Name = $Name
  $Range.Font.Size = $Size
  $Range.Font.Color = $Color
  $Range.Font.Bold = [int]$Bold
  $Range.Font.Italic = [int]$Italic
}

function Add-Paragraph {
  param(
    $Doc,
    [string]$Text,
    [int]$Size = 11,
    [int]$Color = 0x111827,
    [bool]$Bold = $false,
    [bool]$Italic = $false,
    [int]$SpaceAfter = 8,
    [int]$SpaceBefore = 0,
    [int]$Alignment = 0
  )

  $range = $Doc.Content
  $range.Collapse($wdCollapseEnd)
  if ($range.Start -gt 0) {
    $range.InsertParagraphAfter() | Out-Null
    $range.Collapse($wdCollapseEnd)
  }

  $range.Text = $Text
  Set-RangeFont -Range $range -Name 'Calibri' -Size $Size -Color $Color -Bold $Bold -Italic $Italic
  $range.ParagraphFormat.SpaceAfter = $SpaceAfter
  $range.ParagraphFormat.SpaceBefore = $SpaceBefore
  $range.ParagraphFormat.LineSpacingRule = 0
  $range.ParagraphFormat.Alignment = $Alignment
  return $range
}

function Add-SectionHeading {
  param(
    $Doc,
    [string]$Title
  )

  $range = Add-Paragraph -Doc $Doc -Text $Title -Size 14 -Color 0x0F766E -Bold $true -SpaceAfter 6 -SpaceBefore 14
  $range.ParagraphFormat.Borders.Item(3).LineStyle = $wdLineStyleSingle
  $range.ParagraphFormat.Borders.Item(3).LineWidth = $wdLineWidth075pt
  $range.ParagraphFormat.Borders.Item(3).Color = 0xD1D5DB
}

function Add-BodyParagraph {
  param(
    $Doc,
    [string]$Text
  )

  Add-Paragraph -Doc $Doc -Text $Text -Size 11 -Color 0x111827 -SpaceAfter 10 | Out-Null
}

function Add-HighlightBox {
  param(
    $Doc,
    [string]$Heading,
    [string[]]$Lines,
    [int]$BorderColor = 0x0F766E,
    [int]$FillColor = 0xF2FBF8
  )

  $range = $Doc.Content
  $range.Collapse($wdCollapseEnd)
  $range.InsertParagraphAfter() | Out-Null
  $range.Collapse($wdCollapseEnd)

  $table = $Doc.Tables.Add($range, 1, 1)
  $table.AllowAutoFit = $true
  $table.AutoFitBehavior($wdAutoFitWindow)
  $table.Borders.Enable = $true
  $table.Borders.OutsideLineStyle = $wdBorderSingle
  $table.Borders.OutsideColor = $BorderColor
  $table.Borders.InsideLineStyle = 0
  $table.Cell(1,1).Shading.BackgroundPatternColor = $FillColor
  $table.Cell(1,1).Range.Text = ($Heading + "`r" + (($Lines -join "`r")))
  $table.Rows.SetLeftIndent(0, 0)
  $table.TopPadding = 10
  $table.BottomPadding = 10
  $table.LeftPadding = 12
  $table.RightPadding = 12

  $cellRange = $table.Cell(1,1).Range
  Set-RangeFont -Range $cellRange -Name 'Calibri' -Size 11 -Color 0x111827
  $cellRange.Paragraphs.Item(1).Range.Font.Bold = 1
  $cellRange.Paragraphs.Item(1).Range.Font.Color = $BorderColor
  $cellRange.ParagraphFormat.SpaceAfter = 4
}

function Add-BulletSection {
  param(
    $Doc,
    [array]$Items
  )

  foreach ($item in $Items) {
    $titleRange = Add-Paragraph -Doc $Doc -Text $item.Title -Size 11 -Color 0x111827 -Bold $true -SpaceAfter 3 -SpaceBefore 5
    $titleRange.ParagraphFormat.LeftIndent = 0
    $bodyRange = Add-Paragraph -Doc $Doc -Text $item.Body -Size 11 -Color 0x111827 -SpaceAfter 8
    $bodyRange.ParagraphFormat.LeftIndent = 18
    $bodyRange.ParagraphFormat.FirstLineIndent = 0
  }
}

$summaryLines = @(
  'Base operativa del sistema ya construida.',
  'Acceso seguro para usuarios internos ya habilitado.',
  'Registro y seguimiento de reservaciones ya en funcionamiento.',
  'Siguiente enfoque: unidades, choferes y modulos operativos restantes.'
)

$progressItems = @(
  @{ Title = '1. Estructura general del proyecto y sus tres portales'; Body = 'Ya quedo organizada la base del ecosistema digital que contempla el sitio publico, el panel interno de operacion y el portal futuro para clientes. Esto permite que cada parte del sistema tenga un lugar definido desde el inicio y que el crecimiento del proyecto sea ordenado.' },
  @{ Title = '2. Base central de informacion'; Body = 'Se dejo lista la estructura principal para almacenar usuarios, reservaciones, clientes, choferes, unidades y movimientos importantes del sistema. Esto sera la base para operar con informacion centralizada y dejar atras registros dispersos.' },
  @{ Title = '3. Acceso seguro para usuarios internos'; Body = 'Se habilito el mecanismo de acceso para el equipo interno, de forma que el sistema ya puede identificar usuarios autorizados y controlar su entrada. Esto prepara el terreno para que el panel operativo funcione con orden, privacidad y seguimiento.' },
  @{ Title = '4. Registro y seguimiento de reservaciones'; Body = 'Se dejo operativa la base del flujo de reservaciones, incluyendo su alta, consulta, actualizacion y seguimiento por etapas. Este avance es importante porque las reservaciones son el centro de la operacion.' },
  @{ Title = '5. Punto de entrada para solicitudes desde la web publica'; Body = 'Se preparo el canal que recibira las solicitudes hechas desde el sitio publico. Esto permitira que, cuando la parte visible al cliente este terminada, las solicitudes lleguen directamente al sistema interno.' },
  @{ Title = '6. Bitacora interna de acciones importantes'; Body = 'Quedo habilitada la base para registrar accesos y movimientos relevantes dentro del sistema. Esto ayuda a tener mayor control, seguimiento y claridad sobre lo que ocurre dentro de la operacion.' },
  @{ Title = '7. Base lista para continuar con flotilla y choferes'; Body = 'Se dejo preparada la estructura necesaria para avanzar con los modulos de unidades y choferes. Esto permite que el siguiente trabajo se enfoque directamente en la parte operativa de asignacion diaria.' }
)

$word = $null
$doc = $null

try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $doc = $word.Documents.Add()

  $doc.PageSetup.TopMargin = 50
  $doc.PageSetup.BottomMargin = 50
  $doc.PageSetup.LeftMargin = 56
  $doc.PageSetup.RightMargin = 56

  Add-Paragraph -Doc $doc -Text 'REPORTE SEMANAL DE AVANCE' -Size 20 -Color 0x1F2937 -Bold $true -SpaceAfter 12 -SpaceBefore 30 -Alignment 1 | Out-Null
  Add-Paragraph -Doc $doc -Text 'Proyecto DIVOC' -Size 15 -Color 0x0F766E -Bold $true -SpaceAfter 8 -Alignment 1 | Out-Null
  Add-Paragraph -Doc $doc -Text 'Del 18 al 22 de mayo de 2026' -Size 11 -Color 0x6B7280 -SpaceAfter 4 -Alignment 1 | Out-Null
  Add-Paragraph -Doc $doc -Text 'Comercializadora DIVOC, S.A. de C.V.' -Size 11 -Color 0x111827 -SpaceAfter 18 -Alignment 1 | Out-Null

  Add-HighlightBox -Doc $doc -Heading 'Resumen semanal' -Lines $summaryLines

  Add-SectionHeading -Doc $doc -Title 'Resumen ejecutivo'
  Add-BodyParagraph -Doc $doc -Text 'Durante esta semana se construyo la base operativa del proyecto DIVOC. El trabajo se concentro en dejar lista la estructura central del sistema, con el objetivo de que las siguientes etapas puedan enfocarse en los modulos visibles para la operacion diaria de la empresa.'
  Add-BodyParagraph -Doc $doc -Text 'Al cierre de la semana ya existe una base funcional ordenada sobre la cual se seguira montando el resto del proyecto. Esto permite avanzar con mayor seguridad y continuidad en las siguientes fases, reduciendo retrabajos y facilitando que cada modulo nuevo se integre correctamente con los demas.'

  Add-SectionHeading -Doc $doc -Title 'Avances logrados esta semana'
  Add-BulletSection -Doc $doc -Items $progressItems

  Add-SectionHeading -Doc $doc -Title 'Estado actual del proyecto'
  Add-HighlightBox -Doc $doc -Heading 'Estado general' -Lines @(
    'La base del sistema ya esta construida y el proyecto cuenta con una estructura central estable para seguir creciendo.',
    'El trabajo actual esta concentrado en los modulos internos que sostienen la operacion.',
    'La parte publica del sitio y el panel visual todavia siguen en construccion.',
    'El proyecto avanza conforme a lo previsto para esta etapa inicial.'
  ) -BorderColor 0x1F2937 -FillColor 0xF8FAFC
  Add-BodyParagraph -Doc $doc -Text 'En terminos generales, el proyecto avanza conforme a lo previsto para esta etapa inicial. Lo realizado hasta ahora no se queda en boceto: ya representa una base real de funcionamiento sobre la que se continuara construyendo.'

  Add-SectionHeading -Doc $doc -Title 'Lo que sigue la proxima semana'
  Add-BodyParagraph -Doc $doc -Text 'Durante la siguiente etapa se buscara completar el modulo de unidades o vehiculos, para continuar despues con el modulo de choferes. Una vez cubiertos esos dos elementos operativos, el trabajo podra avanzar hacia clientes, cuentas y tablero general.'
  Add-BodyParagraph -Doc $doc -Text 'Tambien se seguira preparando lo necesario para que mas adelante el sitio publico y el panel operativo ya puedan mostrarse de forma visible y util para la empresa. El avance continuara por etapas ordenadas, priorizando primero lo que sostiene la operacion interna y despues lo que se presenta al usuario final.'

  Add-SectionHeading -Doc $doc -Title 'Cierre'
  Add-BodyParagraph -Doc $doc -Text 'El proyecto cerro la semana con una base mucho mas solida que la del punto de partida. El avance realizado permite continuar con orden, claridad y continuidad en los siguientes modulos.'

  $doc.SaveAs2($docxPath)
  $doc.ExportAsFixedFormat($pdfPath, $wdExportFormatPDF)
}
finally {
  if ($doc -ne $null) {
    $doc.Close($false)
  }
  if ($word -ne $null) {
    $word.Quit()
  }
  [System.GC]::Collect()
  [System.GC]::WaitForPendingFinalizers()
}

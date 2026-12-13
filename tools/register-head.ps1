param(
  [Parameter(Mandatory)] [string] $Source,
  [Parameter(Mandatory)] [string] $Output,
  [Parameter(Mandatory)] [double] $SourceTopX,
  [Parameter(Mandatory)] [double] $SourceTopY,
  [Parameter(Mandatory)] [double] $SourceChinX,
  [Parameter(Mandatory)] [double] $SourceChinY,
  [Parameter(Mandatory)] [double] $TargetTopX,
  [Parameter(Mandatory)] [double] $TargetTopY,
  [Parameter(Mandatory)] [double] $TargetChinX,
  [Parameter(Mandatory)] [double] $TargetChinY,
  [Parameter(Mandatory)] [double] $SourceBottom,
  # Points in source coordinates, from left to right, defining the lower edge of the head.
  [string] $JawCut = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$sourcePath = (Resolve-Path -LiteralPath $Source).Path
$outputPath = [System.IO.Path]::GetFullPath($Output)
if (Test-Path -LiteralPath $outputPath) { throw "O arquivo de saída já existe: $outputPath" }
$image = [System.Drawing.Image]::FromFile($sourcePath)
try {
  if ($SourceBottom -le 0 -or $SourceBottom -gt $image.Height) { throw 'Limite inferior inválido.' }
  $sourceDistance = [Math]::Sqrt([Math]::Pow($SourceChinX - $SourceTopX, 2) + [Math]::Pow($SourceChinY - $SourceTopY, 2))
  $targetDistance = [Math]::Sqrt([Math]::Pow($TargetChinX - $TargetTopX, 2) + [Math]::Pow($TargetChinY - $TargetTopY, 2))
  if ($sourceDistance -le 0 -or $targetDistance -le 0) { throw 'Pontos anatômicos coincidentes.' }
  $scale = $targetDistance / $sourceDistance
  $angle = ([Math]::Atan2($TargetChinY - $TargetTopY, $TargetChinX - $TargetTopX) - [Math]::Atan2($SourceChinY - $SourceTopY, $SourceChinX - $SourceTopX)) * 180 / [Math]::PI
  $canvas = [System.Drawing.Bitmap]::new(1024, 1024, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  try {
    $graphics = [System.Drawing.Graphics]::FromImage($canvas)
    try {
      $graphics.Clear([System.Drawing.Color]::Transparent)
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $graphics.TranslateTransform([single]$TargetTopX, [single]$TargetTopY)
      $graphics.RotateTransform([single]$angle)
      $graphics.ScaleTransform([single]$scale, [single]$scale)
      $graphics.TranslateTransform([single](-$SourceTopX), [single](-$SourceTopY))
      if ($JawCut) {
        $points = [System.Collections.Generic.List[System.Drawing.PointF]]::new()
        $points.Add([System.Drawing.PointF]::new(0, 0))
        $points.Add([System.Drawing.PointF]::new($image.Width, 0))
        $jaw = @($JawCut.Split(';') | ForEach-Object {
          $pair = $_.Split(',')
          if ($pair.Count -ne 2) { throw 'Cada ponto da mandíbula deve conter x,y.' }
          [System.Drawing.PointF]::new([single]$pair[0], [single]$pair[1])
        })
        if ($jaw.Count -lt 2) { throw 'Informe ao menos dois pontos para a mandíbula.' }
        for ($i = $jaw.Count - 1; $i -ge 0; $i--) { $points.Add($jaw[$i]) }
        $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
        try { $path.AddPolygon($points.ToArray()); $graphics.SetClip($path, [System.Drawing.Drawing2D.CombineMode]::Replace) }
        finally { $path.Dispose() }
      }
      $rect = [System.Drawing.Rectangle]::new(0, 0, $image.Width, [int]$SourceBottom)
      $graphics.DrawImage($image, $rect, 0, 0, $image.Width, [int]$SourceBottom, [System.Drawing.GraphicsUnit]::Pixel)
    } finally { $graphics.Dispose() }
    $canvas.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally { $canvas.Dispose() }
} finally { $image.Dispose() }

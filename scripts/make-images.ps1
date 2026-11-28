# Renders Clearcut's PNG icons and the Open Graph image with System.Drawing
# (Windows PowerShell 5.1). Geometry matches public/mark.svg (64x64 grid).
#   powershell -ExecutionPolicy Bypass -File scripts/make-images.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$pub = Join-Path $root 'public'

function C([string]$hex) { [System.Drawing.ColorTranslator]::FromHtml($hex) }

function RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

# Tile background: rose gradient, lower-right triangle = transparency checkerboard, dashed diagonal.
function DrawTile($g) {
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.RectangleF 0, 0, 64, 64), (C '#ec4899'), (C '#831843'), 45
  $g.FillRectangle($bg, 0, 0, 64, 64)
  $tri = New-Object System.Drawing.Drawing2D.GraphicsPath
  $tri.AddPolygon([System.Drawing.PointF[]]@((New-Object System.Drawing.PointF 64, 0), (New-Object System.Drawing.PointF 64, 64), (New-Object System.Drawing.PointF 0, 64)))
  $state = $g.Save()
  $g.SetClip($tri, [System.Drawing.Drawing2D.CombineMode]::Intersect)
  $white = New-Object System.Drawing.SolidBrush (C '#ffffff')
  $pink = New-Object System.Drawing.SolidBrush (C '#f6c6da')
  for ($y = 0; $y -lt 8; $y++) { for ($x = 0; $x -lt 8; $x++) {
    $b = if ((($x + $y) % 2) -eq 0) { $pink } else { $white }
    $g.FillRectangle($b, $x * 8, $y * 8, 8, 8)
  } }
  $g.Restore($state)
  $pen = New-Object System.Drawing.Pen (C '#ffffff'), 2
  $pen.DashPattern = [single[]]@(2, 1.5)
  $g.DrawLine($pen, 64, 0, 0, 64)
}

# The figure: bust + head in deep plum with a white outline.
function DrawFigure($g) {
  $fill = New-Object System.Drawing.SolidBrush (C '#3b0a20')
  $pen = New-Object System.Drawing.Pen (C '#ffffff'), 2.5
  $pen.LineJoin = 'Round'
  $body = New-Object System.Drawing.Drawing2D.GraphicsPath
  $body.AddBezier(17, 52, 17, 42.5, 23.7, 37, 32, 37)
  $body.AddBezier(32, 37, 40.3, 37, 47, 42.5, 47, 52)
  $body.CloseFigure()
  $g.FillPath($fill, $body); $g.DrawPath($pen, $body)
  $g.FillEllipse($fill, 23.5, 17, 17, 17); $g.DrawEllipse($pen, 23.5, 17, 17, 17)
}

function NewCanvas([int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.PixelOffsetMode = 'HighQuality'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  return @($bmp, $g)
}

function DrawMark($g, [bool]$fullBleed, [float]$figScale) {
  $state = $g.Save()
  if (-not $fullBleed) { $g.SetClip((RoundRect 0 0 64 64 14)) }
  DrawTile $g
  $g.Restore($state)
  $state = $g.Save()
  $g.TranslateTransform(32, 33); $g.ScaleTransform($figScale, $figScale); $g.TranslateTransform(-32, -33)
  DrawFigure $g
  $g.Restore($state)
}

function Icon([int]$size, [string]$file, [bool]$fullBleed, [float]$figScale) {
  $bmp, $g = NewCanvas $size $size
  $s = $size / 64.0
  $g.ScaleTransform($s, $s)
  DrawMark $g $fullBleed $figScale
  $bmp.Save((Join-Path $pub $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

Icon 192 'icon-192.png' $false 1.0
Icon 512 'icon-512.png' $false 1.0
Icon 512 'icon-maskable-512.png' $true 0.72
Icon 180 'apple-touch-icon.png' $true 0.85

# Open Graph image 1200x630
$bmp, $g = NewCanvas 1200 630
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Rectangle 0, 0, 1200, 630), (C '#150c11'), (C '#4a0f2c'), 30
$g.FillRectangle($bg, 0, 0, 1200, 630)
$state = $g.Save()
$g.TranslateTransform(80, 95)
$g.ScaleTransform(2.4, 2.4)
DrawMark $g $false 1.0
$g.Restore($state)
$white = New-Object System.Drawing.SolidBrush (C '#f7e8ef')
$rose = New-Object System.Drawing.SolidBrush (C '#f472b6')
$soft = New-Object System.Drawing.SolidBrush (C '#d9b8c7')
$fBrand = New-Object System.Drawing.Font 'Segoe UI', 64, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$fTitle = New-Object System.Drawing.Font 'Segoe UI', 58, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$fSub = New-Object System.Drawing.Font 'Segoe UI', 34, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString('Clear', $fBrand, $white, 260, 118)
$w = $g.MeasureString('Clear', $fBrand).Width
$g.DrawString('cut', $fBrand, $rose, 260 + $w - 26, 118)
$g.DrawString('Free private background remover', $fTitle, $white, 80, 300)
$g.DrawString('Open-source AI in your browser. No upload, works offline.', $fSub, $soft, 82, 385)
$g.DrawString('Transparent PNG  |  Colour or blur  |  Refine brush  |  Batch ZIP', $fSub, $soft, 82, 440)
$g.DrawString('lance6x5.github.io/background-remover', $fSub, $rose, 82, 530)
$bmp.Save((Join-Path $pub 'og-image.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

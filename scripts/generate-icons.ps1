Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$pub = Join-Path $projectRoot "public"
if (-not (Test-Path $pub)) {
    New-Item -ItemType Directory -Path $pub -Force | Out-Null
}

function New-CashierIcon {
    param([int]$Size, [string]$OutPath)

    $bmp = New-Object System.Drawing.Bitmap $Size, $Size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

    # Background gradient (brand color #2563eb -> #1d4ed8)
    $rect = New-Object System.Drawing.Rectangle 0, 0, $Size, $Size
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $rect,
        [System.Drawing.Color]::FromArgb(37, 99, 235),
        [System.Drawing.Color]::FromArgb(29, 78, 216),
        135.0
    )
    $g.FillRectangle($brush, $rect)

    # Draw the Arabic letter ك (cashier) centered in white
    $fontSize = [Math]::Floor($Size * 0.55)
    $font = New-Object System.Drawing.Font "Segoe UI", $fontSize, ([System.Drawing.FontStyle]::Bold)
    $textBrush = [System.Drawing.Brushes]::White
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center

    $fSize = [single]$Size
    $textRect = New-Object System.Drawing.RectangleF 0, 0, $fSize, $fSize
    $g.DrawString([char]0x643, $font, $textBrush, $textRect, $sf)

    # Save
    $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
    Write-Host "Generated: $OutPath ($Size x $Size)"
}

New-CashierIcon -Size 512 -OutPath (Join-Path $pub "icon-512.png")
New-CashierIcon -Size 192 -OutPath (Join-Path $pub "icon-192.png")
New-CashierIcon -Size 180 -OutPath (Join-Path $pub "apple-touch-icon.png")
New-CashierIcon -Size 32  -OutPath (Join-Path $pub "favicon.png")

Write-Host "All icons generated successfully."
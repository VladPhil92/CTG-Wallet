Add-Type -AssemblyName System.Drawing

$logoPath = Join-Path $PSScriptRoot "public\icons\icon-512.png"
$baseRes  = Join-Path $PSScriptRoot "android\app\src\main\res"
$darkBg   = [System.Drawing.Color]::FromArgb(255, 13, 27, 42)

Write-Host "Logo path: $logoPath"
Write-Host "BaseRes: $baseRes"
Write-Host "Logo exists: $(Test-Path $logoPath)"

$logo = [System.Drawing.Image]::FromFile($logoPath)
Write-Host "Logo size: $($logo.Width)x$($logo.Height)"

$splashes = @(
    @{dir="drawable";             w=480;  h=800 },
    @{dir="drawable-port-mdpi";   w=320;  h=480 },
    @{dir="drawable-port-hdpi";   w=480;  h=800 },
    @{dir="drawable-port-xhdpi";  w=720;  h=1280},
    @{dir="drawable-port-xxhdpi"; w=1080; h=1920},
    @{dir="drawable-port-xxxhdpi";w=1440; h=2560},
    @{dir="drawable-land-mdpi";   w=480;  h=320 },
    @{dir="drawable-land-hdpi";   w=800;  h=480 },
    @{dir="drawable-land-xhdpi";  w=1280; h=720 },
    @{dir="drawable-land-xxhdpi"; w=1920; h=1080},
    @{dir="drawable-land-xxxhdpi";w=2560; h=1440}
)

foreach ($s in $splashes) {
    $outPath = Join-Path $baseRes "$($s.dir)\splash.png"
    Write-Host "Generating: $outPath"
    $bmp = New-Object System.Drawing.Bitmap($s.w, $s.h)
    $g   = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear($darkBg)
    $lSize = [int]([Math]::Min($s.w, $s.h) * 0.42)
    $x = [int](($s.w - $lSize) / 2)
    $y = [int](($s.h - $lSize) / 2)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($logo, $x, $y, $lSize, $lSize)
    $g.Dispose()
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "  Saved: $(Test-Path $outPath) - Size: $((Get-Item $outPath).Length)"
}

$logo.Dispose()
Write-Host "ALL DONE"

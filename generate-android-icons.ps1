Add-Type -AssemblyName System.Drawing

$src    = "C:\Users\Equipo\Desktop\CTG Wallet\ctg-wallet\public\logo-ctg.png"
$resDir = "C:\Users\Equipo\Desktop\CTG Wallet\ctg-wallet\android\app\src\main\res"

$sizes = @{
    "mipmap-mdpi"    = 48
    "mipmap-hdpi"    = 72
    "mipmap-xhdpi"   = 96
    "mipmap-xxhdpi"  = 144
    "mipmap-xxxhdpi" = 192
}

$original = [System.Drawing.Image]::FromFile($src)

foreach ($dir in $sizes.Keys) {
    $px  = $sizes[$dir]
    $bmp = New-Object System.Drawing.Bitmap($px, $px)
    $g   = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.DrawImage($original, 0, 0, $px, $px)
    $g.Dispose()

    $folder = Join-Path $resDir $dir
    $bmp.Save((Join-Path $folder "ic_launcher.png"),       [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Save((Join-Path $folder "ic_launcher_round.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Save((Join-Path $folder "ic_launcher_foreground.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()

    Write-Host "OK $dir => ${px}x${px}px"
}

$original.Dispose()
Write-Host "Todos los iconos generados correctamente."

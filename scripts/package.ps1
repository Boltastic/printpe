param([ValidateSet('desktop','receiver')][string]$DesktopFolder='desktop')
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if(!(Test-Path design/branding/printpe.ico)){
  node scripts/icon.mjs
  if ($LASTEXITCODE) { throw 'Icon build failed' }
}
dotnet publish apps/desktop -c Release -r win-x64 --self-contained true -o "artifacts/$DesktopFolder"
if ($LASTEXITCODE) { throw 'Publish failed' }
$compiler=if(Test-Path .tools/inno/tools/ISCC.exe){'.tools/inno/tools/ISCC.exe'}else{'ISCC.exe'}
& $compiler /Qp "/DDesktopFolder=$DesktopFolder" installer/PrintPe.iss
if ($LASTEXITCODE) { throw 'Installer failed' }
$setup=Get-Item artifacts/PrintPe-Setup.exe
$hash=(Get-FileHash -LiteralPath $setup.FullName -Algorithm SHA256).Hash
"$hash  PrintPe-Setup.exe" | Set-Content artifacts/SHA256SUMS.txt -Encoding ascii
Copy-Item -LiteralPath $setup.FullName -Destination apps/web/public/PrintPe-Setup.exe -Force
@{size=$setup.Length;hash=$hash} | ConvertTo-Json | Set-Content apps/web/release.json -Encoding utf8
Write-Output $hash

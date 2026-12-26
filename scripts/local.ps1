$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$root=(Get-Location).Path
$tools=Join-Path $root '.tools'
New-Item -Force -ItemType Directory -Path "$tools\tmp" | Out-Null
$env:TEMP=$env:TMP="$tools\tmp"
$env:PATH="$tools\java25\bin;$tools\node_modules\.bin;$env:PATH"
$env:FIREBASE_EMULATORS_PATH="$tools\emulators"
$env:NEXT_TELEMETRY_DISABLED='1'
$env:NEXT_PUBLIC_USE_EMULATORS='true'
$env:npm_config_cache="$tools\npm"
$env:PRINTPE_URL='http://127.0.0.1:3000'
$env:PRINTPE_DATA="$tools\pilot"
function Test-LocalPort([int]$Port){
 $socket=New-Object System.Net.Sockets.TcpClient
 try{$socket.Connect('127.0.0.1',$Port);return $true}catch{return $false}finally{$socket.Dispose()}
}
function Start-PrintPeHelper($File,$Arguments,$Log){
 Start-Process -FilePath $File -ArgumentList $Arguments -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput "$tools\$Log.out.log" -RedirectStandardError "$tools\$Log.err.log" -PassThru
}
if(!(Test-LocalPort 9099)){
 if((Test-LocalPort 8080) -or (Test-LocalPort 9199)){throw 'A Firebase emulator port is already occupied.'}
 $emu=Start-PrintPeHelper 'firebase.cmd' 'emulators:start --project demo-printpe --only auth,firestore,storage' 'firebase-local'
}
$deadline=(Get-Date).AddMinutes(3)
while(!(Test-LocalPort 9099) -or !(Test-LocalPort 8080) -or !(Test-LocalPort 9199)){
 if((Get-Date) -gt $deadline){throw 'Firebase startup timed out. Check .tools logs.'}
 Start-Sleep -Seconds 2
}
if(!(Test-LocalPort 3000)){
 $server=Start-PrintPeHelper 'npm.cmd' 'run dev -- --hostname 127.0.0.1' 'web-local'
}
$deadline=(Get-Date).AddMinutes(3)
do{
 try{$health=Invoke-RestMethod -Method Post -Uri "$env:PRINTPE_URL/api" -ContentType 'application/json' -Body '{"op":"health"}'}catch{$health=$null}
 if((Get-Date) -gt $deadline){throw 'Local PrintPe server unavailable. Check port 3000 and .tools logs.'}
 if(!$health){Start-Sleep -Seconds 2}
}until($health)
if($health.mode -ne 'Local emulators'){throw 'Port 3000 does not point to the local PrintPe emulators.'}
if($emu -or $server){$cleanup=Start-PrintPeHelper 'node.exe' 'scripts/cleanup.mjs' 'cleanup-local'}
Write-Host 'PrintPe local pilot is ready at http://127.0.0.1:3000. Use generated files only.'
if(Test-Path artifacts/desktop/PrintPe.exe){Start-Process -FilePath "$root\artifacts\desktop\PrintPe.exe" -WorkingDirectory "$root\artifacts\desktop" -WindowStyle Normal}
else{Write-Host 'Run scripts/package.ps1 to build the Windows app.'}

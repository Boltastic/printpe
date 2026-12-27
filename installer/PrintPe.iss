#ifndef DesktopFolder
#define DesktopFolder "desktop"
#endif
[Setup]
AppId={{661460BF-D53F-4969-9C7D-07A430490F28}
AppName=PrintPe
AppVersion=0.2.0
AppPublisher=PrintPe
DefaultDirName={localappdata}\Programs\PrintPe
DefaultGroupName=PrintPe
DisableProgramGroupPage=yes
DisableDirPage=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19041
OutputDir=..\artifacts
OutputBaseFilename=PrintPe-Setup
SetupIconFile=..\design\branding\printpe.ico
UninstallDisplayIcon={app}\PrintPe.exe
Compression=lzma/fast
Uninstallable=not IsTestInstall
CreateUninstallRegKey=not IsTestInstall
SolidCompression=yes
WizardStyle=modern
CloseApplications=no
VersionInfoVersion=0.2.0.0
[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked
Name: "startup"; Description: "Launch PrintPe on sign-in"; Flags: unchecked
[Files]
Source: "..\artifacts\{#DesktopFolder}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\PrintPe"; Filename: "{app}\PrintPe.exe"; Check: not IsTestInstall
Name: "{userdesktop}\PrintPe"; Filename: "{app}\PrintPe.exe"; Tasks: desktopicon
Name: "{userstartup}\PrintPe"; Filename: "{app}\PrintPe.exe"; Tasks: startup
[Run]
Filename: "{app}\PrintPe.exe"; Description: "Launch PrintPe"; Flags: nowait postinstall skipifsilent unchecked
[Code]
function IsTestInstall(): Boolean;
begin
  Result := ExpandConstant('{param:LOCALTEST|0}') = '1';
end;

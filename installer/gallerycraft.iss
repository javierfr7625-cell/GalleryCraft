; GalleryCraft Desktop — Inno Setup installer script (per-user, no admin required)
; Compile with: ISCC.exe installer\gallerycraft.iss
; Expected release binary: target\release\gallery-desktop.exe

#define MyAppName "GalleryCraft Desktop"
#define MyAppVersion "0.3.0"
#define MyAppPublisher "GalleryCraft"
#define MyAppURL "https://gallerycraft.pages.dev"
#define MyAppExeName "gallery-desktop.exe"

[Setup]
AppId={{8E9B7D4A-2A3C-4B61-9C1E-77F5A9E2B104}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL=https://github.com/javierfr7625-cell/GalleryCraft/releases
DefaultDirName={localappdata}\Programs\GalleryCraft
DefaultGroupName={#MyAppName}
PrivilegesRequired=lowest
OutputDir=..\dist-installer
OutputBaseFilename=GalleryCraft-Desktop-Setup
SetupIconFile=..\crates\gallery-desktop\assets\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "..\target\release\{#MyAppExeName}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

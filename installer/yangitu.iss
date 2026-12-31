#define MyAppName "Yangitu"
#define MyAppVersion "1.3.0"
#define MyAppPublisher "pockysman"
#define MyAppURL "https://github.com/pockysman/yangitu"
#define MyAppExeName "yangitu.exe"

[Setup]
AppId={{8E92D6F4-2C1B-4C7A-9F3B-4A7E2D8C1056}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}/releases
DefaultDirName={localappdata}\Programs\{#MyAppName}
DefaultGroupName={#MyAppName}
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
OutputDir=..\dist-installer
OutputBaseFilename=Yangitu-Setup-{#MyAppVersion}
SetupIconFile=..\src-tauri\icons\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
WizardStyle=modern
Compression=lzma2/ultra64
SolidCompression=yes
CloseApplications=force
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional options:"
Name: "autostart"; Description: "Start Yangitu automatically with Windows"; GroupDescription: "Additional options:"; Flags: unchecked
Name: "autohidetaskbar"; Description: "Enable Windows 'Automatically hide the taskbar'"; GroupDescription: "Additional options:"

[Files]
Source: "..\dist-app\yangitu.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\dist-app\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\Restore-Windows-Taskbar.bat"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{group}\Restore Windows Taskbar"; Filename: "{app}\Restore-Windows-Taskbar.bat"
Name: "{group}\Uninstall {#MyAppName}"; Filename: "{uninstallexe}"
Name: "{userdesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "Yangitu"; ValueData: """{app}\{#MyAppExeName}"""; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{app}\{#MyAppExeName}"; Parameters: "--open-settings --enable-autohide-taskbar"; Description: "Open {#MyAppName} Settings"; Flags: nowait postinstall skipifsilent; Tasks: autohidetaskbar
Filename: "{app}\{#MyAppExeName}"; Parameters: "--open-settings"; Description: "Open {#MyAppName} Settings"; Flags: nowait postinstall skipifsilent; Tasks: not autohidetaskbar

[UninstallRun]
Filename: "{app}\Restore-Windows-Taskbar.bat"; Flags: runhidden skipifdoesntexist; RunOnceId: "RestoreTaskbar"

[Code]
procedure UninstallExistingVersion();
var
  UninstallStr: string;
  ExePath: string;
  Params: string;
  ResultCode: Integer;
  RegKey: string;
begin
  // Stop any running Yangitu process before removing previous version
  Exec('taskkill.exe', '/F /IM {#MyAppExeName}', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);

  RegKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8E92D6F4-2C1B-4C7A-9F3B-4A7E2D8C1056}_is1';
  UninstallStr := '';
  if not RegQueryStringValue(HKCU, RegKey, 'UninstallString', UninstallStr) then
    RegQueryStringValue(HKLM, RegKey, 'UninstallString', UninstallStr);

  if UninstallStr <> '' then
  begin
    ExePath := RemoveQuotes(UninstallStr);
    if FileExists(ExePath) then
    begin
      Params := '/VERYSILENT /NORESTART /SUPPRESSMSGBOXES';
      Exec(ExePath, Params, '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
      Sleep(400);
    end;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssInstall then
  begin
    UninstallExistingVersion();
  end;
end;

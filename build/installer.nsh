; electron-builder does not notice a single leftover process, so an adb server that outlived
; a crash would keep its files locked. Only MirrorX's own adb.exe is closed, never another
; tool's. This also runs when a new version replaces an old one.
!macro customUnInstall
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -C "Get-CimInstance Win32_Process -Filter 'Name=''adb.exe''' | ? { $$_.ExecutablePath -like '*\MirrorX\resources\bin\adb\adb.exe' } | % { Stop-Process -Id $$_.ProcessId -Force }; Start-Sleep -Milliseconds 300"`
  Pop $0
!macroend

; electron-builder keeps a 120 MB copy of the installer for auto-updates, which MirrorX
; does not have.
!macro customInstall
  Delete "$LOCALAPPDATA\mirrorx-updater\installer.exe"
  RMDir "$LOCALAPPDATA\mirrorx-updater"
!macroend

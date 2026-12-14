; A KamiNoval desktop process owns the WebView and the local web-runtime
; sidecar. The sidecar in turn loads better-sqlite3's native module from the
; bundled resource directory. An NSIS in-place update cannot replace that
; module while the sidecar is still running, even when the visible window has
; already gone away. Only terminate KamiNoval's own process tree; never kill a
; generic node.exe because it may belong to another application.
Var KamiNovalDesktopWasRunning

Function StopKamiNovalForInstall
  StrCpy $KamiNovalDesktopWasRunning 0
  nsExec::ExecToStack '"$SYSDIR\tasklist.exe" /FI "IMAGENAME eq kaminoval_desktop.exe" /NH'
  Pop $0
  Pop $1
  ${StrLoc} $2 $1 "kaminoval_desktop.exe" ">"
  ${If} $2 != ""
    StrCpy $KamiNovalDesktopWasRunning 1
    ; Tauri's updater runs in passive mode after it has already requested the
    ; application to exit. Do not leave that non-interactive update waiting on
    ; a dialog; the explicit process-tree stop below is its fallback.
    IfSilent close_kaminoval
    ClearErrors
    ${GetOptions} $CMDLINE "/P" $0
    ${If} ${Errors}
      MessageBox MB_ICONEXCLAMATION|MB_OKCANCEL \
        "KamiNoval 正在运行。继续安装会先关闭应用；尚未保存的编辑可能丢失。请选择“确定”继续，或取消并自行关闭 KamiNoval 后重试。" \
        IDOK close_kaminoval IDCANCEL cancel_install
      cancel_install:
        Abort
    ${EndIf}
  ${EndIf}

  close_kaminoval:
  ; /T includes WebView and the Node child spawned by the desktop shell.
  ExecWait '"$SYSDIR\taskkill.exe" /F /T /IM "kaminoval_desktop.exe"' $0
  ; This second, narrow kill handles an orphaned sidecar left by a prior crash
  ; or a force-closed desktop shell.
  ExecWait '"$SYSDIR\taskkill.exe" /F /T /IM "kaminoval-web-runtime.exe"' $0
  Sleep 1200
FunctionEnd

!macro NSIS_HOOK_PREINSTALL
  Call StopKamiNovalForInstall
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Call un.StopKamiNovalForInstall
!macroend

Function un.StopKamiNovalForInstall
  IfSilent close_kaminoval
  ClearErrors
  ${GetOptions} $CMDLINE "/P" $0
  ${If} ${Errors}
    MessageBox MB_ICONEXCLAMATION|MB_OKCANCEL \
      "继续卸载前会关闭所有 KamiNoval 进程；尚未保存的编辑可能丢失。请选择“确定”继续，或取消并自行关闭 KamiNoval 后重试。" \
      IDOK close_kaminoval IDCANCEL cancel_uninstall
    cancel_uninstall:
      Abort
  ${EndIf}

  close_kaminoval:
  ExecWait '"$SYSDIR\taskkill.exe" /F /T /IM "kaminoval_desktop.exe"' $0
  ExecWait '"$SYSDIR\taskkill.exe" /F /T /IM "kaminoval-web-runtime.exe"' $0
  Sleep 1200
FunctionEnd

; Always refresh the desktop shortcut on install. This prevents Windows from
; retaining a stale shortcut icon when KamiNoval is upgraded.
!macro NSIS_HOOK_POSTINSTALL
  Delete "$DESKTOP\\KamiNoval.lnk"
  CreateShortCut "$DESKTOP\\KamiNoval.lnk" "$INSTDIR\\kaminoval_desktop.exe" "" "$INSTDIR\\kaminoval_desktop.exe" 0
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  Delete "$DESKTOP\\KamiNoval.lnk"
!macroend

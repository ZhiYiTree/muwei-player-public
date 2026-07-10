; lumi-installer hooks for NSIS
; The NSIS installer now runs silently behind the modern lumi-installer.exe wrapper.
; No post-install UI needed here.

!macro NSIS_HOOK_POSTINSTALL
  ; lumi-installer.exe serves as the primary user-facing installer.
  ; When NSIS runs silently, skip the post-install UI.
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Standard NSIS uninstaller handles cleanup.
!macroend

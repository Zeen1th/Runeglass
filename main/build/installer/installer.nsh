; Look and wording of the installer. electron-builder supplies the rest and calls the macros below.
ManifestDPIAware true
SetFont "Segoe UI" 9

!define ART "${__FILEDIR__}"
!define START_TEXT "Start Runeglass"
!define INK "F8EFDC"
!define INK_SOFT "B3A58A"
!define GROUND "1F1912"
!define WELL "110D08"
!define MUI_BGCOLOR "${GROUND}"
!define MUI_TEXTCOLOR "${INK}"

; Overridden when testing next to a real installation.
!ifndef SETTINGS_FOLDER
  !define SETTINGS_FOLDER "runeglass"
!endif
!ifndef STARTUP_NAME
  !define STARTUP_NAME "Runeglass"
!endif

!ifdef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.PaintWindow
!else
  !define MUI_CUSTOMFUNCTION_GUIINIT PaintWindow
!endif

; Dark buttons, boxes and scroll bars exist from Windows 10 1903. Older ones keep the light kind.
!macro Theme WINDOW NAME
  ${If} ${AtLeastBuild} 18362
    System::Call 'uxtheme::#133(p${WINDOW},i1)'
    System::Call 'uxtheme::SetWindowTheme(p${WINDOW},w"${NAME}",p0)'
  ${EndIf}
!macroend

!macro Place WINDOW X Y
  System::Call '*(i${X},i${Y},i0,i0)p.r0'
  System::Call 'user32::MapDialogRect(p$mui.DirectoryPage,pr0)'
  System::Call '*$0(i.r1,i.r2)'
  System::Free $0
  System::Call 'user32::SetWindowPos(p${WINDOW},p0,ir1,ir2,i0,i0,i0x15)'
!macroend

!macro PickArt PERCENT
  File "/oname=$PLUGINSDIR\modern-wizard.bmp" "${ART}\side-${PERCENT}.bmp"
  File "/oname=$PLUGINSDIR\modern-header.bmp" "${ART}\header-${PERCENT}.bmp"
!macroend

!macro PaintFunctions UN
  Function ${UN}PaintWindow
    ; Artwork drawn for this screen's scale, since stretching it blurs the letters.
    System::Call 'user32::GetDC(p0)p.r0'
    System::Call 'gdi32::GetDeviceCaps(pr0,i88)i.r1'
    System::Call 'user32::ReleaseDC(p0,pr0)'
    InitPluginsDir
    ${If} $1 > 144
      !insertmacro PickArt 200
    ${ElseIf} $1 > 120
      !insertmacro PickArt 150
    ${ElseIf} $1 > 96
      !insertmacro PickArt 125
    ${Else}
      !insertmacro PickArt 100
    ${EndIf}
    SetBrandingImage /IMGID=1046 /RESIZETOFIT "$PLUGINSDIR\modern-header.bmp"

    ${If} ${AtLeastBuild} 18362
      System::Call 'uxtheme::#135(i2)'
      System::Call 'dwmapi::DwmSetWindowAttribute(p$HWNDPARENT,i20,*i1,i4)'
    ${EndIf}
    SetCtlColors $HWNDPARENT "${INK}" "${GROUND}"
    SetCtlColors $mui.Header.SubText "${INK_SOFT}" "${GROUND}"
    SetCtlColors $mui.Branding.Text "${INK_SOFT}" "${GROUND}"
    SetCtlColors $mui.Branding.Background "${INK_SOFT}" "${GROUND}"
    ; Drawn as embossed grey behind the line that is meant to be read
    SendMessage $mui.Branding.Background ${WM_SETTEXT} 0 "STR:"
    ; Etched lines are drawn white, so they are shrunk away.
    GetDlgItem $0 $HWNDPARENT 1036
    System::Call 'user32::SetWindowPos(pr0,p0,i0,i0,i0,i0,i0x16)'
    System::Call 'user32::SetWindowPos(p$mui.Line.Standard,p0,i0,i0,i0,i0,i0x16)'
    System::Call 'user32::SetWindowPos(p$mui.Line.FullWindow,p0,i0,i0,i0,i0,i0x16)'
    !insertmacro Theme $mui.Button.Next "DarkMode_Explorer"
    !insertmacro Theme $mui.Button.Cancel "DarkMode_Explorer"
    !insertmacro Theme $mui.Button.Back "DarkMode_Explorer"
  FunctionEnd

  Function ${UN}PaintPage
    Push $0
    Push $1
    Push $2
    FindWindow $0 "#32770" "" $HWNDPARENT
    SetCtlColors $0 "" "${GROUND}"
    StrCpy $1 0
    ${Do}
      FindWindow $1 "" "" $0 $1
      ${If} $1 = 0
        ${ExitDo}
      ${EndIf}
      SetCtlColors $1 "${INK}" "${GROUND}"
      System::Call 'user32::GetClassName(p$1,t.r2,i64)'
      ${Select} $2
        ${Case} "Button"
          !insertmacro Theme $1 "DarkMode_Explorer"
        ${Case} "Edit"
          SetCtlColors $1 "${INK}" "${WELL}"
          !insertmacro Theme $1 "DarkMode_CFD"
        ${Case} "msctls_progress32"
          System::Call 'uxtheme::SetWindowTheme(p$1,w" ",w" ")'
          SendMessage $1 0x409 0 0x5CBDE6
          SendMessage $1 0x2001 0 0x080D11
      ${EndSelect}
    ${Loop}
    System::Call 'user32::InvalidateRect(p$0,p0,i1)'
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd
!macroend

!macro customHeader
  !ifdef BUILD_UNINSTALLER
    !insertmacro PaintFunctions "un."
  !else
    !insertmacro PaintFunctions ""

    Function PaintFolder
      Call PaintPage
      SendMessage $mui.Button.Next ${WM_SETTEXT} 0 "STR:$(^InstallBtn)"
      GetDlgItem $0 $mui.DirectoryPage 1020 ; frame around the folder
      ShowWindow $0 0
      !insertmacro Place $mui.DirectoryPage.Directory 0 24
      !insertmacro Place $mui.DirectoryPage.BrowseButton 218 22
      !insertmacro Place $mui.DirectoryPage.SpaceRequired 0 52
      !insertmacro Place $mui.DirectoryPage.SpaceAvailable 0 63
      System::Call 'user32::GetClientRect(p$mui.DirectoryPage.SpaceRequired,@r0)'
      System::Call '*$0(i,i,i.r1,i.r2)'
      System::Call 'user32::SetWindowPos(p$mui.DirectoryPage.Text,p0,i0,i0,i$1,i$2,i0x16)'
    FunctionEnd

    ; Always a folder of its own, because uninstalling empties it.
    Function OwnFolder
      ${StrContains} $0 "${APP_FILENAME}" $INSTDIR
      ${If} $0 == ""
        StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
      ${EndIf}
    FunctionEnd

    ; The tick box is dark but its own text cannot be coloured, so it is cut to the box and the
    ; text drawn beside it. Its name stays for screen readers.
    Function PaintFinish
      !insertmacro Theme $mui.FinishPage.Run "DarkMode_Explorer"
      System::Call 'user32::GetClientRect(p$mui.FinishPage.Run,@r0)'
      System::Call '*$0(i,i,i.r1,i.r2)'
      IntOp $1 $2 * 2
      IntOp $1 $1 / 3
      System::Call 'user32::SetWindowPos(p$mui.FinishPage.Run,p0,i0,i0,i$1,i$2,i0x16)'
      ${NSD_CreateLabel} 133u 111u 180u 12u "${START_TEXT}"
      Pop $0
      SetCtlColors $0 "${INK}" "${GROUND}"
      ${NSD_AddStyle} $0 0x100
      ${NSD_OnClick} $0 ToggleRun
    FunctionEnd

    Function ToggleRun
      Pop $0
      ${NSD_GetState} $mui.FinishPage.Run $0
      IntOp $0 $0 ^ 1
      ${NSD_SetState} $mui.FinishPage.Run $0
    FunctionEnd
  !endif
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Install Runeglass"
  !define MUI_WELCOMEPAGE_TEXT "See what your loot is worth without leaving Path of Exile 2.$\r$\n$\r$\nCtrl + D over an item or a Runeshape reward shows its price.$\r$\nF6 prices the whole Runeshape panel at once.$\r$\n$\r$\nIt never touches the game's files or memory.$\r$\n$\r$\n$\r$\nAn unofficial fan-made tool, not affiliated with Grinding Gear Games."
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME

  ; Placed here and not by electron-builder, whose own page cannot be given colours.
  !include StrContains.nsh
  !insertmacro skipPageIfUpdated
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW PaintFolder
  !define MUI_PAGE_HEADER_TEXT "Where to install"
  !define MUI_PAGE_HEADER_SUBTEXT "The suggested folder is fine for most people."
  !define MUI_DIRECTORYPAGE_TEXT_TOP "Install Runeglass in:"
  !insertmacro MUI_PAGE_DIRECTORY
!macroend

; Installs for the current user, which needs no administrator rights. The start of the installer
; has set that up already, and doing it again would forget the chosen folder. An installation for
; all users, made with /allusers, is still updated in place.
!macro customInstallMode
  ${If} $hasPerMachineInstallation != "1"
    Abort
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  !define MUI_PAGE_CUSTOMFUNCTION_PRE OwnFolder
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW PaintPage
  !define MUI_PAGE_HEADER_TEXT "Installing"
  !define MUI_PAGE_HEADER_SUBTEXT "This takes less than a minute."
!macroend

!macro customFinishPage
  Function StartApp
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
  FunctionEnd
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION StartApp
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW PaintFinish
  !define MUI_FINISHPAGE_NOREBOOTSUPPORT
  !define MUI_FINISHPAGE_TITLE "Runeglass is ready"
  !define MUI_FINISHPAGE_TEXT "Start it, then play. It waits next to the clock until you press a key.$\r$\n$\r$\nFor settings, press Shift + Space in the game and choose the cog."
  !define MUI_FINISHPAGE_TEXT_LARGE
  !define MUI_FINISHPAGE_RUN_TEXT "${START_TEXT}"
  !insertmacro MUI_PAGE_FINISH
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Remove Runeglass"
  !define MUI_WELCOMEPAGE_TEXT "This removes the app from your PC. Path of Exile 2 is not affected.$\r$\n$\r$\nYou will be asked whether to keep your settings."
  !insertmacro MUI_UNPAGE_WELCOME
  !define MUI_FINISHPAGE_NOREBOOTSUPPORT
  !define MUI_FINISHPAGE_TITLE "Runeglass was removed"
  !define MUI_FINISHPAGE_TEXT "You can close this window."
!macroend

!macro customUnInstall
  ; Updating runs this without any window.
  ${IfNot} ${Silent}
    Call un.PaintPage
  ${EndIf}
  ${IfNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${STARTUP_NAME}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${STARTUP_NAME}"
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your Runeglass settings?" /SD IDNO IDNO keep_settings
    SetShellVarContext current
    RMDir /r "$APPDATA\${SETTINGS_FOLDER}"
    keep_settings:
  ${EndIf}
!macroend

; Shared NSIS installer appearance, safety checks, and uninstaller cleanup for all LYRICX editions.

LangString foliaUserDataPrompt 1033 "Delete user data?"
LangString foliaUserDataPrompt 2052 "是否删除用户数据？"
LangString foliaUserDataPrompt 1057 "Hapus data pengguna?"
LangString foliaUserDataPrompt 1066 "Xóa dữ liệu người dùng?"

LangString foliaInstallerInsideInstDir 1033 "The installer is inside the installation folder:$\r$\n$INSTDIR$\r$\n$\r$\nMove the installer somewhere else (such as the Desktop or Downloads) and run it again."
LangString foliaInstallerInsideInstDir 2052 "安装程序位于安装目录内：$\r$\n$INSTDIR$\r$\n$\r$\n请把安装程序移到其他位置（例如桌面或下载文件夹）后重新运行。"
LangString foliaInstallerInsideInstDir 1057 "Penginstal berada di dalam folder instalasi:$\r$\n$INSTDIR$\r$\n$\r$\nPindahkan penginstal ke tempat lain (misalnya Desktop atau Unduhan), lalu jalankan lagi."
LangString foliaInstallerInsideInstDir 1066 "Trình cài đặt đang nằm trong thư mục cài đặt:$\r$\n$INSTDIR$\r$\n$\r$\nHãy chuyển trình cài đặt sang nơi khác (ví dụ Màn hình nền hoặc Tải xuống) rồi chạy lại."

; Synthwave obsidian & crisp neon typography for MUI2 pages
!define MUI_BGCOLOR "070416"
!define MUI_TEXTCOLOR "F3F7FF"
!define MUI_HEADER_TRANSPARENT_TEXT
!define MUI_HEADERIMAGE_BITMAP_STRETCH "AspectFitHeight"
!define MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH "AspectFitHeight"
!define MUI_ABORTWARNING
!define MUI_INSTFILESPAGE_COLORS "F3F7FF 070416"

!ifndef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_GUIINIT foliaGuiInit

  !macro foliaStyleOuterFrame
    ; Style the wizard parent window & header banner bar in synthwave obsidian & electric cyan
    SetCtlColors $HWNDPARENT "F3F7FF" "070416"
    GetDlgItem $R9 $HWNDPARENT 1034
    ${If} $R9 != 0
      SetCtlColors $R9 "070416" "070416"
    ${EndIf}
    GetDlgItem $R9 $HWNDPARENT 1037
    ${If} $R9 != 0
      SetCtlColors $R9 "00F5D4" "transparent"
    ${EndIf}
    GetDlgItem $R9 $HWNDPARENT 1038
    ${If} $R9 != 0
      SetCtlColors $R9 "CBD5E1" "transparent"
    ${EndIf}
  !macroend

  !macro customInstallMode
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW foliaInstallModeShow
  !macroend

  !macro customPageAfterChangeDir
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW foliaInstFilesShow
  !macroend

  !macro customWelcomePage
    !define MUI_WELCOMEPAGE_TITLE "${LYRICX_WELCOME_TITLE}"
    !define MUI_WELCOMEPAGE_TITLE_3LINES
    !define MUI_WELCOMEPAGE_TEXT "${LYRICX_WELCOME_TEXT}"
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW foliaWelcomeShow
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  !macro customFinishPage
    !ifndef HIDE_RUN_AFTER_FINISH
      Function StartApp
        ${if} ${isUpdated}
          StrCpy $1 "--updated"
        ${else}
          StrCpy $1 ""
        ${endif}
        ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
      FunctionEnd

      !define MUI_FINISHPAGE_RUN
      !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
    !endif
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW foliaFinishShow
    !insertmacro MUI_PAGE_FINISH
  !macroend

  !macro customHeader
    Function foliaGuiInit
      !insertmacro foliaStyleOuterFrame
    FunctionEnd

    Function foliaWelcomeShow
      !insertmacro foliaStyleOuterFrame
      SetCtlColors $mui.WelcomePage "F3F7FF" "070416"
      SetCtlColors $mui.WelcomePage.Title "00F5D4" "070416"
      SetCtlColors $mui.WelcomePage.Text "DCE6F7" "070416"
    FunctionEnd

    Function foliaInstallModeShow
      !insertmacro foliaStyleOuterFrame
      SetCtlColors $MultiUser.InstallModePage "F3F7FF" "070416"
      SetCtlColors $MultiUser.InstallModePage.Text "DCE6F7" "070416"
      SetCtlColors $RadioButtonLabel1 "CBD5E1" "070416"
      System::Call 'uxtheme::SetWindowTheme(p $MultiUser.InstallModePage.AllUsers, w "", w "")'
      SetCtlColors $MultiUser.InstallModePage.AllUsers "00F5D4" "070416"
      System::Call 'uxtheme::SetWindowTheme(p $MultiUser.InstallModePage.CurrentUser, w "", w "")'
      SetCtlColors $MultiUser.InstallModePage.CurrentUser "F3F7FF" "070416"
    FunctionEnd

    Function foliaInstFilesShow
      !insertmacro foliaStyleOuterFrame
      FindWindow $R8 "#32770" "" $HWNDPARENT
      ${If} $R8 != 0
        SetCtlColors $R8 "F3F7FF" "070416"
        GetDlgItem $R9 $R8 1006
        ${If} $R9 != 0
          SetCtlColors $R9 "00F5D4" "070416"
        ${EndIf}
        GetDlgItem $R9 $R8 1027
        ${If} $R9 != 0
          SetCtlColors $R9 "F3F7FF" "070416"
        ${EndIf}
      ${EndIf}
    FunctionEnd

    Function foliaFinishShow
      !insertmacro foliaStyleOuterFrame
      SetCtlColors $mui.FinishPage "F3F7FF" "070416"
      SetCtlColors $mui.FinishPage.Title "00F5D4" "070416"
      SetCtlColors $mui.FinishPage.Text "DCE6F7" "070416"
      !ifndef HIDE_RUN_AFTER_FINISH
        System::Call 'uxtheme::SetWindowTheme(p $mui.FinishPage.Run, w "", w "")'
        SetCtlColors $mui.FinishPage.Run "00F5D4" "070416"
      !endif
    FunctionEnd
  !macroend
!endif

!ifndef BUILD_UNINSTALLER
  ; electron-builder's running-app check treats every process whose path
  ; starts with $INSTDIR as the app, so an installer placed inside the
  ; installation folder finds itself and hangs while trying to close it.
  ; Defining customCheckAppRunning skips the template's own include of
  ; getProcessInfo.nsh and its pid variable, so bring them in here.
  !include "getProcessInfo.nsh"
  Var pid

  !macro customCheckAppRunning
    StrLen $R0 "$INSTDIR\"
    StrCpy $R1 "$EXEDIR\" $R0
    ${if} $R1 == "$INSTDIR\"
      MessageBox MB_OK|MB_ICONSTOP "$(foliaInstallerInsideInstDir)" /SD IDOK
      Quit
    ${endif}

    !insertmacro IS_POWERSHELL_AVAILABLE
    !insertmacro _CHECK_APP_RUNNING
  !macroend
!endif

!macro customUnInstall
  ; Electron always uses per-user app data, so look under the current user's
  ; roaming profile even when the installation itself is per-machine.
  ${if} $installMode == "all"
    SetShellVarContext current
  ${endif}

  IfFileExists "$APPDATA\${APP_FILENAME}\*.*" 0 folia_skipUserDataPrompt

  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(foliaUserDataPrompt)" /SD IDNO IDYES folia_deleteUserData
  Goto folia_skipUserDataPrompt

  folia_deleteUserData:
    RMDir /r "$APPDATA\${APP_FILENAME}"
    !ifdef APP_PRODUCT_FILENAME
      RMDir /r "$APPDATA\${APP_PRODUCT_FILENAME}"
    !endif
    !ifdef APP_PACKAGE_NAME
      RMDir /r "$APPDATA\${APP_PACKAGE_NAME}"
    !endif

  folia_skipUserDataPrompt:
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endif}
!macroend

; LyricXY YouTube Music Edition NSIS branding and custom hooks.

!define LYRICX_WELCOME_TITLE "Welcome to LyricXY v${VERSION}"
!define LYRICX_WELCOME_TEXT "Where music meets another dimension.$\r$\n$\r$\n• Native YouTube Music streaming && synced lyrics$\r$\n• 21 built-in visualizers inc. Neon, Fisheye TV && Retro CRT$\r$\n• Desktop live wallpaper && OBS overlay support$\r$\n$\r$\nClick Next to choose your installation options."

!ifndef BUILD_UNINSTALLER
  !define MUI_FINISHPAGE_TITLE "LyricXY v${VERSION} Installed"
  !define MUI_FINISHPAGE_TITLE_3LINES
  !define MUI_FINISHPAGE_TEXT "LyricXY is ready on your PC.$\r$\n$\r$\nLaunch the app below or switch visualizers anytime using Ctrl+K or the bottom HUD."
!endif

!include "installerCommon.nsh"

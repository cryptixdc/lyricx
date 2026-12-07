; LYRICX Visualizer (Spotify Edition) NSIS branding and custom hooks.

!define LYRICX_WELCOME_TITLE "Welcome to LYRICX Visualizer v${VERSION}"
!define LYRICX_WELCOME_TEXT "Turn background Spotify playback into live visual cinema.$\r$\n$\r$\n• Automatic Windows Media (SMTC) Spotify detection$\r$\n• 19 visualizers including WebGL2 Retro CRT && 6 shaders$\r$\n• Live LRCLIB synced lyrics && adaptive artwork themes$\r$\n$\r$\nClick Next to configure your installation."

!ifndef BUILD_UNINSTALLER
  !define MUI_FINISHPAGE_TITLE "LYRICX Visualizer Ready"
  !define MUI_FINISHPAGE_TITLE_3LINES
  !define MUI_FINISHPAGE_TEXT "Play any track in Spotify Desktop, then launch LYRICX Visualizer below.$\r$\n$\r$\nPress S or hover the bottom HUD to cycle styles."
!endif

!include "installerCommon.nsh"

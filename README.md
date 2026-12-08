<div align="center">

<img src=".github/assets/release-ytm-banner.png" width="100%" alt="LYRICX v1.3.0 — Fisheye Update">

<br/>

[![Website](https://img.shields.io/badge/Website-lyricxy.github.io-38BDF8?style=for-the-badge&logo=googlechrome&logoColor=white)](https://lyricxy.github.io/)
[![Release](https://img.shields.io/badge/Flagship%20Release-v1.3.0-FF3CAC?style=for-the-badge)](https://github.com/cryptixdc/lyricx/releases/tag/v1.3.0)
[![Visualizer](https://img.shields.io/badge/Companion-v1.3.0--visualizer-4DFF91?style=for-the-badge&logo=spotify&logoColor=03050a)](https://github.com/cryptixdc/lyricx/releases/tag/v1.3.0-visualizer)
[![Android](https://img.shields.io/badge/Android-v1.3.0%20APK-38BDF8?style=for-the-badge&logo=android&logoColor=white)](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/LYRICX-1.3.0-android.apk)
[![License](https://img.shields.io/badge/License-AGPL--3.0-94A3B8?style=for-the-badge)](LICENSE)

> **Spherical optics meet real-time music visualization.**  
> 20 GPU-accelerated lyric stages · Hardware-convex **Fisheye TV** motion shader · **Android v1.3.0** Media3 & pure `#000000` OLED Always-On Display.

[Live Web Studio](https://lyricxy.github.io/music.html) • [All 20 Visualizers](https://lyricxy.github.io/about.html) • [Downloads (Desktop & Android)](https://lyricxy.github.io/download.html)

</div>

---

## Visual Engine Highlights (v1.3.0 — Fisheye Update)

<table>
  <tr>
    <td width="38%" align="center">
      <img src=".github/assets/release-fisheye-preview.png" alt="Fisheye TV CH-07 WebGL2" />
      <sub><b>Fisheye TV · CH-07</b><br/>Barrel lens curvature, chroma edge bleed & curved VU ring</sub>
    </td>
    <td width="38%" align="center">
      <img src=".github/assets/release-crt-preview.png" alt="Retro CRT CH-04 WebGL2" />
      <sub><b>Retro CRT · CH-04</b><br/>Aperture-grille RGB phosphor triad & scanline beat bounce</sub>
    </td>
    <td width="24%" align="center">
      <img src=".github/assets/release-android-mobile.png" alt="Android v1.3.0 Mobile Stage" width="160" />
      <sub><b>Android v1.3.0</b><br/>Media3 audio + OLED AOD</sub>
    </td>
  </tr>
</table>

### What's New in `v1.3.0`
- **Fisheye TV Visualizer (`fisheye`):** Spherical barrel-distortion WebGL2 monitor with motion-graphic bounce, curved perimeter spectrum arcs, scanline modulation, and safe-margin beveled OSD telemetry (`CH-07 · FISHEYE TV`).
- **20 Synced Visualizers + 6 Dynamic Backdrops:** Works across Electron Desktop, Spotify Companion, Web Studio, and Android APK (`Fisheye TV`, `Retro CRT`, `Nebbia`, `Monet`, `Tempera`, `Fume`, `Lumière`, `Hanabi`, `Diorama`, `Machi`, `Pendolo`, `Metaphor`, `Tilt`, `Claddagh`, `Classic`, `Sonnet`, `Cappella`, `Cadenza`, `Partita`, `Still`).
- **Android v1.3.0 (`versionCode 6`) Critical Fixes & Upgrades:**
  - **Zero `e.addListener(...).then` Crash / Zero Recovery Screen:** Hardened Capacitor native plugin bridge (`addPluginListener` + `Promise.resolve(...)`) so synchronous Android Java plugin proxy returns (`MediaLibrary`, `AlwaysOnDisplay`, `VisualizerBridge`, `App`) initialize cleanly on every phone.
  - **Zero Black-Screen Boot & Instant Offline Stage:** Bundled uncompressed stereo WAV studio demo tracks paired with Android Media3 (`androidx.media3:media3-exoplayer` + `media3-session`) and lockscreen controls.
  - **OLED Always-On Display (AOD) Suite:** True `#000000` pixel duty cycle (`<10%`), automatic Lissajous anti-burn-in pixel orbit, charging auto-stand, and proximity pocket dim.
  - **Interpolated 60 FPS Audio Clock:** Eliminates visualizer jitter and lockstep lag across low-power devices.

---

## Downloads — `v1.3.0` Flagship Desktop & Android

| Platform | Package | Size | Direct Download |
| :--- | :--- | :--- | :--- |
| **Android (Full Edition + Offline + AOD)** | `LYRICX-1.3.0-android.apk` | `77.6 MB` | [Download APK](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/LYRICX-1.3.0-android.apk) |
| **Android (Spotify / System Companion)** | `LYRICX-VIS-1.3.0-android.apk` | `77.6 MB` | [Download Companion APK](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/LYRICX-VIS-1.3.0-android.apk) |
| **Windows 10 / 11 (x64 Installer)** | `LYRICX-Setup-1.3.0.exe` | `153 MB` | [Download .exe](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/LYRICX-Setup-1.3.0.exe) |
| **macOS Apple Silicon (M1–M4)** | `LYRICX-1.3.0-arm64.dmg` | `175 MB` | [Download arm64 .dmg](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/LYRICX-1.3.0-arm64.dmg) |
| **macOS Intel (x64)** | `LYRICX-1.3.0-x64.dmg` | `179 MB` | [Download x64 .dmg](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/LYRICX-1.3.0-x64.dmg) |
| **Linux Universal (AppImage)** | `LYRICX-1.3.0-linux-x86_64.AppImage` | `196 MB` | [Download AppImage](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/LYRICX-1.3.0-linux-x86_64.AppImage) |
| **Linux Ubuntu / Debian (.deb)** | `LYRICX-1.3.0-linux-amd64.deb` | `151 MB` | [Download .deb](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0/LYRICX-1.3.0-linux-amd64.deb) |

---

## Companion Edition — `v1.3.0-visualizer` (Spotify & System Audio)

<div align="center">
<img src=".github/assets/release-visualizer-banner.png" width="100%" alt="LYRICX Visualizer v1.3.0-visualizer">
</div>

<br/>

Standalone zero-login lyric visualizer that attaches directly to Spotify, Apple Music, or active desktop audio via **Windows SMTC**, **macOS AppleScript**, and **Linux MPRIS D-Bus**—delivering the full suite of 20 GPU stages with a compact footprint.

| Platform | Package | Size | Direct Download |
| :--- | :--- | :--- | :--- |
| **Windows 10 / 11 (x64)** | `LYRICX-VIS-Setup-1.3.0.exe` | `107 MB` | [Download .exe](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0-visualizer/LYRICX-VIS-Setup-1.3.0.exe) |
| **macOS Apple Silicon** | `LYRICX-VIS-1.3.0-arm64.dmg` | `124 MB` | [Download arm64 .dmg](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0-visualizer/LYRICX-VIS-1.3.0-arm64.dmg) |
| **macOS Intel (x64)** | `LYRICX-VIS-1.3.0-x64.dmg` | `128 MB` | [Download x64 .dmg](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0-visualizer/LYRICX-VIS-1.3.0-x64.dmg) |
| **Linux AppImage** | `LYRICX-VIS-1.3.0-linux-x86_64.AppImage` | `132 MB` | [Download AppImage](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0-visualizer/LYRICX-VIS-1.3.0-linux-x86_64.AppImage) |
| **Linux Ubuntu / Debian** | `LYRICX-VIS-1.3.0-linux-amd64.deb` | `105 MB` | [Download .deb](https://github.com/cryptixdc/lyricx/releases/download/v1.3.0-visualizer/LYRICX-VIS-1.3.0-linux-amd64.deb) |

---

## Website & Interactive Preview (`docs/`)

Visit **[lyricxy.github.io](https://lyricxy.github.io/)** for the completely redesigned Obsidian Optical Studio showcase:
- **Motion Reel Showcase:** Live MP4/WebM captures of Fisheye TV, Retro CRT, and Android v1.3.0 Stage
- **Live Browser Studio (`/music.html`):** Real WebAudio `AnalyserNode` FFT + local MP3/WAV + LRC parser running directly in the browser
- **20-Visualizer Matrix (`/about.html`):** Interactive category explorer for every shader & procedural background
- **Release Portal (`/download.html`):** Auto-detected installer router with verified SHA/file sizes across `v1.3.0` and `v1.3.0-visualizer`

---

## Local Development

```bash
# Install dependencies
npm install

# Run typecheck & architectural boundary guard (Dedicatus)
npm run typecheck
npm run dedicatus

# Run Vitest unit tests
npm run test:unit

# Desktop Electron dev server
npm run dev

# Build Android Mobile Bundle & Sync Capacitor
npm run build:mobile
npx cap sync android
```

<details>
<summary>Android APK Build Environment Requirements (JDK 21 + Android SDK)</summary>

```powershell
$env:JAVA_HOME="D:\Java\jdk-21"
$env:ANDROID_HOME="D:\Android\Sdk"
cd android
.\gradlew.bat assembleYtmDebug assembleVisualizerDebug --no-daemon
```

Generated APKs:
- `android/app/build/outputs/apk/ytm/debug/app-ytm-debug.apk`
- `android/app/build/outputs/apk/visualizer/debug/app-visualizer-debug.apk`

</details>

---

## License

Licensed under the [AGPL-3.0 License](LICENSE). Originally based on Folia (`folia`) and expanded by Aaron for the LYRICX Desktop, Web Studio, and Android Media3 editions.

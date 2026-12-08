<div align="center">

<img src=".github/assets/release-ytm-banner.png" width="100%" alt="LYRICX — Digital Music Universe">

<br><br>

[![Website](https://img.shields.io/badge/Website-lyricxy.github.io-FF3CAC?style=for-the-badge)](https://lyricxy.github.io/) [![Desktop](https://img.shields.io/badge/Desktop-v1.3.0-8B5CF6?style=for-the-badge)](../../releases/tag/v1.3.0) [![Android](https://img.shields.io/badge/Android-v1.3.0-3DDC84?style=for-the-badge&logo=android&logoColor=white)](../../releases/tag/v1.3.0) [![Spotify Visualizer](https://img.shields.io/badge/Edition-Spotify%20Visualizer-00F5D4?style=for-the-badge&logo=spotify&logoColor=080812)](../../releases/tag/v1.3.0-visualizer) [![License](https://img.shields.io/badge/License-AGPL--3.0-5B21B6?style=for-the-badge)](LICENSE)

<br>

> **"Where music meets another dimension — a desktop & Android music suite with 20 lyric visualizers (including Fisheye TV & Retro CRT), Media3 ExoPlayer Hi-Fi playback, native lockscreen controls, hardware OLED Always-On Display, and standalone Spotify companion edition."**

<br>

| [<img src="docs/assets/windows.svg" width="32" alt="Windows"><br>**Windows**<br><sub>`.exe` Installer</sub>](../../releases/download/v1.3.0/LYRICX-Setup-1.3.0.exe) | [<img src="docs/assets/apple.svg" width="34" alt="macOS"><br>**macOS**<br><sub>Apple Silicon & Intel `.dmg`</sub>](../../releases/tag/v1.3.0) | [<img src="docs/assets/linux.svg" width="34" alt="Linux"><br>**Linux**<br><sub>`AppImage` & `.deb`</sub>](../../releases/tag/v1.3.0) | [<img src="https://img.shields.io/badge/%20-3DDC84?style=for-the-badge&logo=android&logoColor=white" height="32" alt="Android"><br>**Android `v1.3.0`**<br><sub>`.apk` Download</sub>](../../releases/download/v1.3.0/LYRICX-1.3.0-android.apk) |
|:---:|:---:|:---:|:---:|

**[Download Desktop & Android (`v1.3.0`) →](../../releases/tag/v1.3.0)** · **[Download Spotify Visualizer (`v1.3.0-visualizer`) →](../../releases/tag/v1.3.0-visualizer)** · **[Visit Official Website →](https://lyricxy.github.io/)**

</div>

---

## Three Editions, Built for How You Listen

| Edition | Music Source | Supported Platforms | Direct Release |
|---|---|---|---|
| **LYRICX Desktop** | YouTube Music + Local FLAC/MP3 Hi-Fi | Windows, macOS, Linux | [Get `v1.3.0` →](../../releases/tag/v1.3.0) |
| **LYRICX Android + OLED AOD** | Stream · Media3 Hi-Fi · Offline Studio Pack · External Sync | Android 7.0+ (Lockscreen AOD 8.1+) | [Get `v1.3.0` →](../../releases/tag/v1.3.0) |
| **LYRICX Visualizer** | Spotify playing in the background (SMTC / AppleScript / MPRIS) | Windows, macOS, Linux | [Get `v1.3.0-visualizer` →](../../releases/tag/v1.3.0-visualizer) |

<br>

<div align="center">

<img src=".github/assets/release-visualizer-banner.png" width="100%" alt="LYRICX Visualizer — Spotify Edition">

<br><br>

<img src=".github/assets/release-visualizer-live.png" width="90%" alt="LYRICX Visualizer Live Preview">

<sub>Live desktop capture of <strong>LYRICX Visualizer</strong> running in <code>Sonnet</code> mode with synced LRCLIB lyrics and album artwork palette extraction.</sub>

</div>

---

## Key Highlights

- **New in `v1.3.0` — Fisheye TV Motion Visualizer (`fisheye`)** — Convex spherical WebGL2 fisheye optics shader with beveled CRT cabinet bezel, chromatic edge split, curved 32-band stereo VU spectrum arcs, rotating reticle ring, kinetic spring word lock-in trails, `CH-07` broadcast HUD, and 4 palettes (`Broadcast`, `Vaporwave`, `Emerald`, `Theme`).
- **Zero-Lag Shader Pipeline & Android Black Screen Fix (`v1.3.0`)** — Eliminated per-word CPU `shadowBlur` spikes and per-frame `texImage2D` reallocations (`texSubImage2D` reuse), capped mobile DPR safely, removed costly WebGL backdrop blur layers, compiled mobile assets for Chrome 79+ WebViews + LightningCSS color lowering + inline boot recovery HUD.
- **Retro CRT Broadcast Visualizer (`crt`)** — WebGL2 curved phosphor monitor shader with vignette bezel, animated scanlines, RGB chromatic aberration, SMPTE timecode & audio dB HUD (`● REC`), kinetic word lock-in snap, and transient glitch bursts.
- **YouTube Music Native (`v1.3.0`)** — One focused player for searching, streaming, managing playlists, and viewing synced lyrics without clutter.
- **Background Spotify Visualizer (`v1.3.0-visualizer`)** — Leave Spotify running in the background; LYRICX detects the active song automatically, downloads synced lyrics from LRCLIB, pulls high-res cover artwork, and renders all **20 visualizers**.
- **20 Lyric Visualizer Styles + 6 Animated Backgrounds** — Instant switching from minimal editorial typography to fluid WebGL/canvas shaders.
- **Desktop Extras (`v1.3.0`)** — OBS / Chrome lyrics display overlay, live wallpaper mode, and system tray controls.
- **Flagship Android Build + Media3 ExoPlayer + Hardware OLED AOD (`v1.3.0`, `versionCode 5`)** — Powered by `AndroidX Media3 ExoPlayer` with live PCM spectrum capture, 3 bundled offline lossless studio demo tracks, all **20 lyric visualizers + 6 animated backgrounds**, native Lockscreen `MediaSession` & over-lockscreen stage toggle, local `MediaStore` scanner, YouTube Music streaming, external player notification listener sync, burn-in-safe Lissajous OLED AOD with proximity pocket blackout, and Android System Screen Saver (`DreamService`).
- **Multilingual & Offline Fonts** — English (`EN`), Malayalam (`ML`), Indonesian (`ID`), and Vietnamese (`VI`) UI with bundled fonts.

<details>
<summary><strong>Explore all 20 Lyric Styles &amp; 6 Animated Backgrounds</strong></summary>

<br>

**20 Lyric Visualizer Styles**
`Cadenza` · `Cappella` · `Claddagh` · `Classic` · `Diorama` · `Fisheye TV` · `Fume` · `Hanabi` · `Lumiere` · `Machi` · `Metaphor` · `Monet` · `Nebbia` · `Partita` · `Pendolo` · `Retro CRT` · `Sonnet` · `Still` · `Tempera` · `Tilt`

**6 Animated Backgrounds**
`Common` · `Latent` · `Monet` · `Nomand` · `Sora` · `URL`

</details>

---

## Installation Tutorial

### 1. Windows (`Windows 10 / 11 · 64-bit`)

1. Download your preferred installer:
   - **YouTube Music Edition:** [`LYRICX-Setup-1.3.0.exe`](../../releases/download/v1.3.0/LYRICX-Setup-1.3.0.exe)
   - **Spotify Visualizer Edition:** [`LYRICX-VIS-Setup-1.3.0.exe`](../../releases/download/v1.3.0-visualizer/LYRICX-VIS-Setup-1.3.0.exe)
2. Double-click the `.exe` installer and follow the setup wizard (you can choose any install folder).
3. Launch **LYRICX** or **LYRICX Visualizer** from your Start Menu or Desktop shortcut.

> [!TIP]
> For **LYRICX Visualizer**, start playing any song in **Spotify Desktop** first or while the visualizer is open — synced lyrics and album colors load automatically.

---

### 2. macOS (`Apple Silicon M-series` & `Intel`)

1. Download the matching `.dmg` for your Mac:
   - **Apple Silicon (`arm64`):** [`LYRICX-1.3.0-arm64.dmg`](../../releases/download/v1.3.0/LYRICX-1.3.0-arm64.dmg) · [`LYRICX-VIS-1.3.0-arm64.dmg`](../../releases/download/v1.3.0-visualizer/LYRICX-VIS-1.3.0-arm64.dmg)
   - **Intel (`x64`):** [`LYRICX-1.3.0-x64.dmg`](../../releases/download/v1.3.0/LYRICX-1.3.0-x64.dmg) · [`LYRICX-VIS-1.3.0-x64.dmg`](../../releases/download/v1.3.0-visualizer/LYRICX-VIS-1.3.0-x64.dmg)
2. Open the `.dmg` file and drag the app into your **Applications** folder.
3. On first launch, macOS Gatekeeper may warn that the build is ad-hoc signed:
   - Open **Finder → Applications**, **right-click** the app → click **Open** → click **Open** again.

---

### 3. Linux (`AppImage` or `.deb`)

**Option A — Universal AppImage (any distro):**

1. Download [`LYRICX-1.3.0-linux-x86_64.AppImage`](../../releases/download/v1.3.0/LYRICX-1.3.0-linux-x86_64.AppImage) or [`LYRICX-VIS-1.3.0-linux-x86_64.AppImage`](../../releases/download/v1.3.0-visualizer/LYRICX-VIS-1.3.0-linux-x86_64.AppImage).
2. Make it executable and run it:

```bash
chmod +x LYRICX-*.AppImage
./LYRICX-*.AppImage
```

**Option B — Debian / Ubuntu (`.deb`):**

```bash
sudo apt install ./LYRICX-*.deb
```

*(For background Spotify detection on Linux, ensure `playerctl` / MPRIS is available so Spotify Desktop exposes active track metadata.)*

---

### 4. Android (`Unified v1.3.0 · Android 7.0+ / Lockscreen AOD 8.1+`)

1. Download the flagship APK for your edition from [`v1.3.0`](../../releases/tag/v1.3.0):
   - **Unified Main Edition:** [`LYRICX-1.3.0-android.apk`](../../releases/download/v1.3.0/LYRICX-1.3.0-android.apk)
   - **Visualizer Companion Edition:** [`LYRICX-VIS-1.3.0-android.apk`](../../releases/download/v1.3.0/LYRICX-VIS-1.3.0-android.apk)
2. Tap the downloaded APK file and allow **Install unknown apps** for your browser or file manager if prompted.
3. Because the APK is debug-signed, tap **More details → Install anyway** when Google Play Protect asks.
4. Open **LYRICX**, tap any track in **Offline Hi-Fi Studio Pack** or **Explore**, switch visualizers & backgrounds in **All 20** (try **Fisheye TV**!), and open **AOD Setup** to grant audio storage (`MediaStore`), Notification Listener (for external Spotify/YTM sync), or System Screen Saver (`LYRICX Ambient Lyrics`).

---

## Using the Spotify Visualizer Edition

1. Play any track in **Spotify** on Windows, macOS, or Linux.
2. Open **LYRICX Visualizer** — it automatically reads system media playback (Windows Media SMTC + Spotify window fallback, macOS AppleScript, or Linux MPRIS).
3. Hover the bottom HUD (or press arrow keys / **`S`**) to switch between all **20 lyric visualizer styles**, **6 backgrounds**, font size, cover-reactive theme colors, **Always on Top**, and **Fullscreen**.

---

## Troubleshooting

- **macOS says the app cannot be opened or is damaged:** Right-click the app in Applications → **Open** → **Open** (first launch only).
- **Android blocks APK installation:** Enable installs from your browser/file manager, then tap **More details → Install anyway**.
- **Visualizer is waiting for Spotify on Windows:** Make sure Spotify is actively playing audio (not paused on another browser tab) and restart LYRICX Visualizer if you upgraded from an older build.
- **Visualizer bars react cleanly without a mic/loopback device:** When a system audio loopback device isn't active, visuals smoothly follow track playback timing. (On macOS, install a virtual audio device like BlackHole for live waveform input.)
- **No synced lyrics found for a song:** LRCLIB may not have timed lyrics for that exact title/artist, or your network was offline. Tap **Refresh lyrics** to retry.

---

## Official Website

Explore curated tracks, visual previews, and downloads at **[https://lyricxy.github.io/](https://lyricxy.github.io/)**:

| Page | Link |
|---|---|
| **Home** | https://lyricxy.github.io/ |
| **Web Studio** | https://lyricxy.github.io/music.html |
| **Visualizers** | https://lyricxy.github.io/about.html |
| **Download** | https://lyricxy.github.io/download.html |

---

## Credits & License

Developer: **Aaron** · Open-source under **[AGPL-3.0](LICENSE)**.

<div align="center">

<br>

**[Download Desktop `v1.1.0` →](../../releases/tag/v1.1.0)** · **[Download Android `v1.2.0-android` →](../../releases/tag/v1.2.0-android)** · **[Download Visualizer `v1.1.0-visualizer` →](../../releases/tag/v1.1.0-visualizer)** · **[Website →](https://lyricxy.github.io/)**

</div>

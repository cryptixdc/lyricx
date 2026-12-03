// LYRICX Visualizer preload — narrow renderer-to-main bridge for background Spotify, lyrics, and window state.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('visualizerBridge', {
    getTrack: () => ipcRenderer.invoke('vis:get-track'),
    getStatus: () => ipcRenderer.invoke('vis:status'),
    fetchLyrics: (query) => ipcRenderer.invoke('vis:fetch-lyrics', query),
    fetchCover: (query) => ipcRenderer.invoke('vis:fetch-cover', query),
    setAlwaysOnTop: (enabled) => ipcRenderer.invoke('vis:set-always-on-top', enabled),
    toggleFullscreen: () => ipcRenderer.invoke('vis:toggle-fullscreen'),
    getWindowState: () => ipcRenderer.invoke('vis:get-window-state'),
    onTrack: (callback) => {
        const listener = (_event, payload) => callback(payload);
        ipcRenderer.on('vis:track', listener);
        return () => ipcRenderer.removeListener('vis:track', listener);
    },
    onStatus: (callback) => {
        const listener = (_event, payload) => callback(payload);
        ipcRenderer.on('vis:status', listener);
        return () => ipcRenderer.removeListener('vis:status', listener);
    },
});

// src/services/onlineMusic/mobileCatalog.ts
// Re-exports platform mobile catalog helpers behind a neutral module name for the mobile build.

export { buildYtmExternalUrl as buildStreamExternalUrl, findYtmMobileFallback as findStreamFallback, mountYtmEmbedPlayer as mountStreamEmbedPlayer, searchYtmMobileSongs as searchStreamCatalog, type MobileHttpPoster, type StreamCatalogTrack, type StreamEmbedHandle } from './ytm/mobileInnertube';

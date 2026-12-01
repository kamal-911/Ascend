// Minimal service worker so Chrome treats Ascend as an installable app.
// Pages always load from the network; if the phone is offline, show a short message.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(
        "<!doctype html><meta name=viewport content='width=device-width'><body style='background:#000;color:#ddd;font-family:sans-serif;padding:2rem'><h2>You're offline</h2><p>Ascend needs internet. Reconnect and try again.</p>",
        { headers: { "Content-Type": "text/html" } },
      ),
    ),
  );
});

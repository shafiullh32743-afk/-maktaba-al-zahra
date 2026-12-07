// مكتبہ الزھراء - سروس ورکر
// 1) ایپ انسٹال ہونے کے لیے ضروری ہے
// 2) آف لائن: دیکھے ہوئے صفحات اور ان کی فائلیں فون/کمپیوٹر میں محفوظ رہتی ہیں، نیٹ نہ ہو تو وہی کھلتے ہیں
// 3) نئے آرڈر کی اطلاع (نوٹیفکیشن) دکھاتا ہے
const CACHE = "maktaba-v3";
// لوکل ڈیولپمنٹ میں کیشنگ بند (ورنہ پرانا کوڈ نظر آتا رہتا ہے)
const IS_LOCAL = self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);

const OFFLINE_HTML =
  '<!doctype html><html lang="ur" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>انٹرنیٹ نہیں ہے</title></head><body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#334155;text-align:center"><div style="padding:16px"><h2>انٹرنیٹ دستیاب نہیں</h2><p>یہ صفحہ پہلے کبھی نیٹ کے ساتھ نہیں کھولا گیا، اس لیے آف لائن نہیں کھل سکتا۔ ایک بار نیٹ آن کر کے کھول لیں۔</p></div></body></html>';

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || IS_LOCAL) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  const accept = req.headers.get("accept") || "";
  const isDoc = req.mode === "navigate" || accept.includes("text/html");
  const isStatic = url.pathname.startsWith("/_next/static/") || /\.(png|jpg|jpeg|svg|ico|webp|woff2?|css|js)$/.test(url.pathname);

  if (isStatic) {
    // فائلیں: پہلے محفوظ شدہ، ورنہ نیٹ سے لے کر محفوظ کریں
    event.respondWith(
      caches.match(req, { ignoreVary: true }).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  if (isDoc) {
    // صفحات: پہلے نیٹ سے تازہ، نہ ملے تو محفوظ شدہ
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(req, { ignoreVary: true })
            .then((hit) => hit || caches.match(req, { ignoreSearch: true, ignoreVary: true }))
            .then((hit) => hit || new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } }))
        )
    );
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "مكتبہ الزھراء", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      dir: "rtl",
      lang: "ur",
      data: { url: data.url || "/orders" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/orders";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
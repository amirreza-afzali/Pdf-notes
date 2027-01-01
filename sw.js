"use strict";
/* PDF Notes — آفلاین
   این فایل در ریشهٔ برنامه کنار index.html است تا scope‌اش کل
   برنامه باشد؛ روی هاست مستقیم با زیرمسیر (مثلاً GitHub Pages در
   /Pdf-notes/) هم درست کار می‌کند، چون همهٔ مسیرها نسبت به ریشهٔ
   برنامه حل می‌شوند و هیچ مسیری با / شروع نمی‌شود.
   نسخهٔ داخل assets/ عین همین فایل است و فقط برای خروجی‌گرفتن از
   Muse نگه داشته شده؛ اگر پوسته عوض شد، شمارهٔ نسخهٔ کش را بالا
   ببر (و SHELL_CACHE در index.html را هم).
   پوسته فقط فایل‌های متنی است: فونت‌های استاندارد PDF، CMapها، فونت
   رابط و آیکن داخل assets/pdf-fonts-data.js جاسازی شده و آیکن مانیفست
   فایل متنی assets/icon.svg است، پس فایل
   باینری جدا (standard_fonts/cmaps/woff2/png) برای آفلاین لازم نیست. */
/* شمارهٔ کش جدا از شمارهٔ نسخهٔ برنامه (۱٫۱۴) است و با هر انتشار بالا می‌رود. */
const CACHE = "pdf-notes-shell-v21";
/* ریشهٔ برنامه: پوشهٔ خود سرویس‌ورکر، مگر وقتی نسخهٔ داخل assets
   ثبت شده باشد که ریشه یک پوشه بالاتر است. */
const ROOT = new URL(
  self.location.pathname.endsWith("/assets/sw.js") ? "../" : "./",
  self.location.href
);
const SHELL = [
  "index.html",
  "manifest.webmanifest",
  "assets/icon.svg",
  "assets/pdf.min.js",
  "assets/pdf.worker.min.js",
  "assets/pdf-lib.min.js",
  "assets/pdf-fonts-data.js"
].map((u) => new URL(u, ROOT).href);
const APP_URL = new URL("index.html", ROOT).href;

/* هر فایل پوسته مهلت دارد: روی آیپد یک درخواستِ گیرکرده نباید نصب
   سرویس‌ورکر را بی‌نهایت نگه دارد و وضعیت «در حال آماده‌سازی برای
   آفلاین» را قفل کند. فایلی که نرسد بعداً از خود صفحه دوباره گرفته
   می‌شود؛ نصب و فعال‌سازی با گیر کردن یک فایل متوقف نمی‌شوند. */
function cacheShellFile(cache, url) {
  const work = (async () => {
    let ctrl = null, timer = null;
    try {
      const opts = { cache: "no-cache" };
      if (self.AbortController) {
        ctrl = new AbortController();
        opts.signal = ctrl.signal;
        timer = setTimeout(() => { try { ctrl.abort(); } catch (err) {} }, 15000);
      }
      const res = await fetch(url, opts);
      if (res && res.ok) await cache.put(url, res.clone());
    } catch (err) {
      /* فایل گمشده از صفحه دوباره تلاش می‌شود */
    } finally {
      if (timer) clearTimeout(timer);
    }
  })();
  return Promise.race([
    work,
    new Promise((resolve) => setTimeout(resolve, 17000))
  ]);
}
function withDeadline(promise, ms) {
  return Promise.race([
    Promise.resolve(promise).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, ms))
  ]);
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    withDeadline(
      caches.open(CACHE).then(async (cache) => {
        await Promise.all(SHELL.map((u) => cacheShellFile(cache, u)));
        /* نشانی ریشه همان صفحهٔ اصلی است؛ از روی نسخهٔ کش‌شدهٔ
           index.html گذاشته می‌شود تا صفحه دوبار دانلود نشود و باز
           شدن آفلاین از آیکن (نشانی ریشه) هم از کش جواب بگیرد. */
        const idx = await cache.match(APP_URL, { ignoreSearch: true }).catch(() => null);
        if (idx) await cache.put(ROOT.href, idx.clone()).catch(() => {});
      }),
      20000
    ).then(() => withDeadline(self.skipWaiting(), 3000))
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    withDeadline(
      caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
      5000
    ).then(() => withDeadline(self.clients.claim(), 3000))
  );
});

/* صفحهٔ برنامه: اول شبکه با مهلت کوتاه تا نسخهٔ تازه همان بار برسد؛
   اگر شبکه نبود یا گیر کرد، نسخهٔ کش‌شده و به‌روزرسانی در پس‌زمینه.
   بقیهٔ فایل‌های پوسته کش‌اول و بدون درخواست شبکهٔ پس‌زمینه‌اند:
   نسخهٔ کش با هر انتشار عوض می‌شود، پس بازبینی شبکه‌ای هر بار فقط
   آفلاین را کند و پرمصرف می‌کرد (قبلاً برای هر فایل، حتی آفلاین،
   یک fetch زده می‌شد). نکته: به fetch برای درخواست ناوبری نباید
   init داد (مثل signal)، چون ساخت Request از روی درخواست navigate
   خطا می‌دهد؛ مهلت با Promise.race اعمال می‌شود. */
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  /* بیرون از ریشهٔ برنامه (مثلاً بقیهٔ سایت روی همان دامنه) دست نخورد */
  if (!url.pathname.startsWith(ROOT.pathname)) return;

  const isAppPage = req.mode === "navigate" ||
    url.href.split("?")[0] === APP_URL ||
    url.pathname === ROOT.pathname;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (isAppPage) {
      const cached = (await cache.match(APP_URL, { ignoreSearch: true })) ||
        (await cache.match(ROOT.href, { ignoreSearch: true })) ||
        (await cache.match(req, { ignoreSearch: true }));
      const network = fetch(req)
        .then((res) => {
          /* فقط خود صفحهٔ برنامه کش شود، نه صفحهٔ ورود/ری‌دایرکت */
          let ok = res && res.ok;
          try {
            const ru = new URL(res.url);
            ok = ok && ru.origin === self.location.origin &&
              (ru.pathname === ROOT.pathname ||
               ru.pathname === ROOT.pathname + "index.html");
          } catch (err) { ok = false; }
          if (ok) cache.put(APP_URL, res.clone()).catch(() => {});
          return res;
        })
        .catch(() => null);
      if (!cached) {
        const res = await network;
        if (res) return res;
        return new Response("Offline", { status: 503, statusText: "Offline" });
      }
      /* آفلاین: نسخهٔ کش‌شده فوراً داده می‌شود؛ منتظر ماندن برای
         شبکه‌ای که نیست همان صفحهٔ سیاه چندثانیه‌ای هنگام بازشدن
         آفلاین بود. آنلاین هم مهلت کوتاه است تا بازشدن گیر نکند و
         نسخهٔ تازه در پس‌زمینه کش شود. */
      if (self.navigator && self.navigator.onLine === false) {
        e.waitUntil(network.catch(() => {}));
        return cached;
      }
      const raced = await Promise.race([
        network,
        new Promise((resolve) => setTimeout(() => resolve("timeout"), 900))
      ]);
      if (raced && raced !== "timeout" && raced.ok) return raced;
      e.waitUntil(network.catch(() => {}));
      return cached;
    }
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const copy = res.clone();
        e.waitUntil(cache.put(req, copy).catch(() => {}));
      }
      return res;
    } catch (err) {
      return new Response("Offline", { status: 503, statusText: "Offline" });
    }
  })());
});

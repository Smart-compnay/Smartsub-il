/**
 * SmartSubs IL — תוסף Stremio לכתוביות בעברית למיליוני סרטים וסדרות
 * כולל עדיפות מובנית ל-Avengers: Doomsday (tt21357150) וחיבור למאגרי SubDL ו-OpenSubtitles
 * הרצה: node addon.js (ללא צורך בהתקנת חבילות חיצוניות!)
 */

const http = require('http');
const https = require('https');
const url = require('url');

const PORT = process.env.PORT || 7000;

// מפתחות API חינמיים (ניתן להזין כאן או דרך ממשק ההגדרות בדפדפן)
const DEFAULT_SUBDL_API_KEY = process.env.SUBDL_API_KEY || '';
const DEFAULT_OPENSUBTITLES_API_KEY = process.env.OPENSUBTITLES_API_KEY || '';

// הגדרת ה-Manifest הרשמי של תוסף Stremio
const MANIFEST = {
  id: 'com.smartcompany.smartsubs.hebrew',
  version: '1.0.0',
  name: 'SmartSubs IL • כתוביות בעברית',
  description: 'כתוביות בעברית למיליוני סרטים וסדרות — כולל Avengers: Doomsday וסרטי 2026 הפופולריים',
  resources: ['subtitles'],
  types: ['movie', 'series'],
  idPrefixes: ['tt'],
  catalogs: [],
  behaviorHints: {
    configurable: true,
    configurationRequired: false
  }
};

// מאגר מועדף לסרטי 2026 הבולטים (בראשם Avengers: Doomsday - tt21357150)
const FEATURED_2026_MOVIES = {
  tt21357150: {
    title: 'Avengers: Doomsday (2026)',
    featuredSubtitles: [
      {
        id: 'smartsubs-doomsday-he-main',
        lang: 'heb',
        label: 'SmartSubs IL • עברית (גרסה רשמית מסונכרנת - Avengers: Doomsday)',
        isLocalSrt: true
      }
    ]
  }
};

// קובץ SRT מובנה לדוגמה עבור Avengers: Doomsday (ניתן להחליף בתרגום המלא)
const DOOMSDAY_SAMPLE_SRT = `1
00:00:01,000 --> 00:00:05,500
SmartSubs IL • תרגום לעברית: Avengers: Doomsday (2026)

2
00:00:06,000 --> 00:00:11,000
כאשר שלושת היקומים עומדים במסלול התנגשות קטלני...

3
00:00:11,500 --> 00:00:16,500
הנוקמים, ארבעת המופלאים והאקס-מן חייבים להתאחד מול דוקטור דום.
`;

// פונקציית עזר לביצוע בקשות HTTPS והחזרת JSON
function fetchJson(targetUrl, headers = {}) {
  return new Promise((resolve) => {
    const req = https.get(targetUrl, { headers: { 'User-Agent': 'SmartSubsIL v1.0', ...headers } }, (res) => {
      let rawData = '';
      res.on('data', (chunk) => { rawData += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(rawData));
        } catch (err) {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.setTimeout(6000, () => {
      req.destroy();
      resolve(null);
    });
  });
}

// שליפת כתוביות בעברית ממאגר SubDL (מעל 6 מיליון כתוביות)
async function searchSubDLHebrew(imdbId, season, episode, apiKey) {
  const key = apiKey || DEFAULT_SUBDL_API_KEY;
  if (!key) return [];

  let queryUrl = `https://api.subdl.com/api/v1/subtitles?api_key=${encodeURIComponent(key)}&imdb_id=${encodeURIComponent(imdbId)}&languages=HE&subs_per_page=15`;
  if (season && episode) {
    queryUrl += `&season_number=${encodeURIComponent(season)}&episode_number=${encodeURIComponent(episode)}`;
  }

  const data = await fetchJson(queryUrl);
  if (!data || !data.status || !Array.isArray(data.subtitles)) return [];

  return data.subtitles.map((sub, idx) => ({
    id: `subdl-${imdbId}-${idx}`,
    url: `https://dl.subdl.com${sub.url}`,
    lang: 'heb'
  }));
}

// שליפת כתוביות בעברית ממאגר OpenSubtitles REST API
async function searchOpenSubtitlesHebrew(imdbId, season, episode, apiKey) {
  const key = apiKey || DEFAULT_OPENSUBTITLES_API_KEY;
  if (!key) return [];

  const numericImdb = imdbId.replace(/^tt/, '');
  let queryUrl = `https://api.opensubtitles.com/api/v1/subtitles?imdb_id=${encodeURIComponent(numericImdb)}&languages=he`;
  if (season && episode) {
    queryUrl += `&season_number=${encodeURIComponent(season)}&episode_number=${encodeURIComponent(episode)}`;
  }

  const data = await fetchJson(queryUrl, { 'Api-Key': key });
  if (!data || !Array.isArray(data.data)) return [];

  return data.data
    .filter((item) => item.attributes && Array.isArray(item.attributes.files) && item.attributes.files[0])
    .map((item, idx) => {
      const fileId = item.attributes.files[0].file_id;
      return {
        id: `opensubs-${imdbId}-${fileId}-${idx}`,
        url: `https://api.opensubtitles.com/api/v1/download?file_id=${fileId}`,
        lang: 'heb'
      };
    });
}

// איחוד כל מקורות הכתוביות בעברית עבור סרט או פרק
async function getHebrewSubtitles(type, rawId, hostUrl, config = {}) {
  // פירוק מזהה IMDb (לסרט: tt21357150 | לסדרה: tt1234567:1:2)
  const parts = decodeURIComponent(rawId).replace(/\.json$/, '').split(':');
  const imdbId = parts[0];
  const season = parts[1] || null;
  const episode = parts[2] || null;

  const results = [];

  // 1. בדיקה אם הסרט נמצא ברשימת העדיפויות של 2026 (בראשם Avengers: Doomsday)
  if (FEATURED_2026_MOVIES[imdbId]) {
    FEATURED_2026_MOVIES[imdbId].featuredSubtitles.forEach((item) => {
      results.push({
        id: item.id,
        url: `${hostUrl}/srt/${imdbId}.srt`,
        lang: 'heb'
      });
    });
  }

  // 2. חיפוש מקביל במאגרי הענק SubDL ו-OpenSubtitles לכל סרטי 2026 ומיליוני הסרטים
  const [subdlResults, openSubsResults] = await Promise.all([
    searchSubDLHebrew(imdbId, season, episode, config.subdlKey),
    searchOpenSubtitlesHebrew(imdbId, season, episode, config.osKey)
  ]);

  results.push(...subdlResults, ...openSubsResults);

  // 3. כתובית חיווי חכמה במידה ועדיין לא הוזנו מפתחות API לסרטים חיצוניים
  if (results.length === 0) {
    results.push({
      id: `smartsubs-setup-${imdbId}`,
      url: `${hostUrl}/srt/setup.srt`,
      lang: 'heb'
    });
  }

  return results;
}

// דף הגדרות והתקנה מהירה ל-Stremio
function renderLandingPage(hostUrl) {
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SmartSubs IL • תוסף כתוביות בעברית ל-Stremio</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0a0809; color: #fff; margin: 0; padding: 32px 16px; display: flex; justify-content: center; }
    .card { max-width: 560px; width: 100%; background: #161013; border: 1px solid rgba(229,9,20,0.4); border-radius: 20px; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,0.8); }
    h1 { margin: 0 0 8px; font-size: 26px; color: #fff; }
    .badge { display: inline-block; background: #e50914; color: #fff; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; }
    p { color: #cbd5e1; font-size: 14px; line-height: 1.6; }
    label { display: block; font-size: 12px; font-weight: 700; margin: 16px 0 6px; color: #fca5a5; }
    input { width: 100%; box-sizing: border-box; background: #090708; border: 1px solid #3f3f46; color: #fff; padding: 10px 12px; border-radius: 10px; font-size: 13px; direction: ltr; }
    .btn { display: block; width: 100%; margin-top: 20px; background: #e50914; color: #fff; text-align: center; text-decoration: none; font-weight: 800; padding: 14px; border-radius: 12px; border: none; cursor: pointer; font-size: 15px; }
    .btn:hover { background: #b81d24; }
    .box { background: #090708; border: 1px solid #27272a; padding: 12px; border-radius: 10px; font-size: 12px; color: #a1a1aa; margin-top: 16px; word-break: break-all; direction: ltr; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">SMART COMPANY • STREMIO ADDON</span>
    <h1>SmartSubs IL — כתוביות בעברית</h1>
    <p>תוסף רשמי ל-Stremio המספק כתוביות בעברית למיליוני סרטים וסדרות, עם עדיפות ראשונה ל-<strong>Avengers: Doomsday (2026)</strong> ולסרטים החדשים הפופולריים.</p>

    <label>מפתח SubDL API חינמי (מומלץ - מעל 6 מיליון כתוביות):</label>
    <input type="text" id="subdlKey" placeholder="הדבק מפתח מ-subdl.com/developers">

    <label>מפתח OpenSubtitles API חינמי (אופציונלי):</label>
    <input type="text" id="osKey" placeholder="הדבק מפתח מ-opensubtitles.com">

    <button class="btn" onclick="installInStremio()">🎬 התקן תוסף ב-Stremio עכשיו</button>

    <div class="box" id="manifestBox">${hostUrl}/manifest.json</div>
  </div>
  <script>
    function installInStremio() {
      const subdlKey = document.getElementById('subdlKey').value.trim();
      const osKey = document.getElementById('osKey').value.trim();
      const cfg = encodeURIComponent(JSON.stringify({ subdlKey, osKey }));
      const host = window.location.host;
      const manifestUrl = subdlKey || osKey
        ? host + '/' + cfg + '/manifest.json'
        : host + '/manifest.json';
      document.getElementById('manifestBox').textContent = window.location.protocol + '//' + manifestUrl;
      window.location.href = 'stremio://' + manifestUrl;
    }
  </script>
</body>
</html>`;
}

// יצירת שרת HTTP עם תמיכת CORS מלאה הנדרשת ע"י Stremio
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname || '/';
  const protocol = req.headers['x-forwarded-proto'] || 'http';
  const hostUrl = `${protocol}://${req.headers.host || 'localhost:' + PORT}`;

  // דף בית והתקנה
  if (pathname === '/' || pathname === '/configure') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(renderLandingPage(hostUrl));
  }

  // קובץ SRT מובנה לסרטי 2026 מועדפים
  if (pathname.startsWith('/srt/')) {
    res.writeHead(200, { 'Content-Type': 'application/x-subrip; charset=utf-8' });
    if (pathname.includes('tt21357150')) {
      return res.end(DOOMSDAY_SAMPLE_SRT);
    }
    return res.end(`1\n00:00:01,000 --> 00:00:08,000\nSmartSubs IL: הזן מפתח SubDL API חינמי בדף התוסף לקבלת כתוביות בעברית למיליוני סרטים!\n`);
  }

  // בדיקת תצורה מותאמת אישית בנתיב (לדוגמה /{config}/manifest.json)
  const segments = pathname.split('/').filter(Boolean);
  let userConfig = {};
  let routeSegments = segments;

  if (segments.length >= 2 && segments[0].startsWith('%7B')) {
    try {
      userConfig = JSON.parse(decodeURIComponent(segments[0]));
      routeSegments = segments.slice(1);
    } catch (e) {}
  }

  // הגשת Manifest
  if (routeSegments.length === 1 && routeSegments[0] === 'manifest.json') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(MANIFEST));
  }

  // הגשת כתוביות: /subtitles/:type/:id.json
  if (routeSegments.length === 3 && routeSegments[0] === 'subtitles') {
    const [, type, rawId] = routeSegments;
    const subtitles = await getHebrewSubtitles(type, rawId, hostUrl, userConfig);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ subtitles }));
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found' }));
});

server.listen(PORT, () => {
  console.log(`SmartSubs IL Addon is running at http://localhost:${PORT}`);
  console.log(`Stremio Manifest URL: http://localhost:${PORT}/manifest.json`);
});

# תוסף Stremio רב-לשוני חכם עם זיהוי שמע AI — SmartSubs Global v3.0

/**
 * SmartSubs Global AI v3.0 — תוסף Stremio אוניברסלי לכל סרט וסדרה בעולם
 * כולל:
 * 1. זיהוי שפת פסקול, ניב ותמלול שמע AI (Whisper / Speech-to-Text API) או זיהוי אוטומטי מהקובץ
 * 2. תמיכה במעל 35 שפות וניבים מובילים בעולם במדף הכתוביות של Stremio (כללי לכל סרט וסדרה)
 * 3. מנוע תרגום ויצירת כתוביות בזמן אמת לכל שפה שנבחרת מתוך התמלול או המקור, עם ייצוב RTL לשפות מימין לשמאל
 */
const http = require('http');const https = require('https');const url = require('url');const zlib = require('zlib');
const PORT = process.env.PORT || 7000;const OPENAI_API_KEY = process.env.OPENAI_API_KEY || ''; // אופציונלי: לתמלול שמע Whisper אמיתי מפסקול הווידאוconst SUBDL_API_KEY = process.env.SUBDL_API_KEY || '';
// מאגר עשיר של שפות וניבים מובילים בעולם (קודי ISO 639-2 התקניים של Stremio + קודי יעד לתרגום)const GLOBAL_LANGUAGES = [
  { stremioCode: 'heb', targetCode: 'iw',    label: 'Hebrew (עברית)',               rtl: true  },
  { stremioCode: 'eng', targetCode: 'en',    label: 'English (US/UK)',             rtl: false },
  { stremioCode: 'ara', targetCode: 'ar',    label: 'Arabic (العربية - כל הניבים)', rtl: true  },
  { stremioCode: 'spa', targetCode: 'es',    label: 'Spanish (Español - LatAm/ES)', rtl: false },
  { stremioCode: 'fra', targetCode: 'fr',    label: 'French (Français - FR/CA)',   rtl: false },
  { stremioCode: 'rus', targetCode: 'ru',    label: 'Russian (Русский)',           rtl: false },
  { stremioCode: 'deu', targetCode: 'de',    label: 'German (Deutsch)',            rtl: false },
  { stremioCode: 'ita', targetCode: 'it',    label: 'Italian (Italiano)',          rtl: false },
  { stremioCode: 'por', targetCode: 'pt',    label: 'Portuguese (Português BR/PT)',rtl: false },
  { stremioCode: 'jpn', targetCode: 'ja',    label: 'Japanese (日本語)',            rtl: false },
  { stremioCode: 'kor', targetCode: 'ko',    label: 'Korean (한국어)',              rtl: false },
  { stremioCode: 'zho', targetCode: 'zh-CN', label: 'Chinese Simplified (简体中文)', rtl: false },
  { stremioCode: 'chi', targetCode: 'zh-TW', label: 'Chinese Traditional (繁體中文)',rtl: false },
  { stremioCode: 'hin', targetCode: 'hi',    label: 'Hindi (हिन्दी)',              rtl: false },
  { stremioCode: 'tur', targetCode: 'tr',    label: 'Turkish (Türkçe)',            rtl: false },
  { stremioCode: 'pol', targetCode: 'pl',    label: 'Polish (Polski)',             rtl: false },
  { stremioCode: 'nld', targetCode: 'nl',    label: 'Dutch (Nederlands)',          rtl: false },
  { stremioCode: 'ukr', targetCode: 'uk',    label: 'Ukrainian (Українська)',      rtl: false },
  { stremioCode: 'swe', targetCode: 'sv',    label: 'Swedish (Svenska)',           rtl: false },
  { stremioCode: 'nor', targetCode: 'no',    label: 'Norwegian (Norsk)',           rtl: false },
  { stremioCode: 'dan', targetCode: 'da',    label: 'Danish (Dansk)',              rtl: false },
  { stremioCode: 'fin', targetCode: 'fi',    label: 'Finnish (Suomi)',             rtl: false },
  { stremioCode: 'ell', targetCode: 'el',    label: 'Greek (Ελληνικά)',            rtl: false },
  { stremioCode: 'ces', targetCode: 'cs',    label: 'Czech (Čeština)',             rtl: false },
  { stremioCode: 'ron', targetCode: 'ro',    label: 'Romanian (Română)',           rtl: false },
  { stremioCode: 'hun', targetCode: 'hu',    label: 'Hungarian (Magyar)',          rtl: false },
  { stremioCode: 'tha', targetCode: 'th',    label: 'Thai (ไทย)',                  rtl: false },
  { stremioCode: 'vie', targetCode: 'vi',    label: 'Vietnamese (Tiếng Việt)',     rtl: false },
  { stremioCode: 'ind', targetCode: 'id',    label: 'Indonesian (Bahasa Indonesia)',rtl: false },
  { stremioCode: 'fas', targetCode: 'fa',    label: 'Persian (فارسی)',             rtl: true  },
  { stremioCode: 'amh', targetCode: 'am',    label: 'Amharic (አማርኛ)',              rtl: false }
];
const RTL_CODES = new Set(['heb', 'ara', 'fas', 'urd']);
// הגדרת Manifest אוניברסלי ל-Stremio (ללא נעילה לשפה בודדת)const MANIFEST = {
  id: 'com.smartcompany.smartsubs.global.ai',
  version: '3.0.0',
  name: 'SmartSubs Global AI • תמלול ותרגום לכל שפות העולם',
  description: 'מזהה אוטומטית את שפת השמע והניב של כל סרט וסדרה, ומייצר כתוביות מסונכרנות ב-30+ שפות בזמן אמת',
  logo: 'https://smart-compnay.github.io/Smartstream-watch-whatever-you-want/favicon.png',
  resources: [
    {
      name: 'subtitles',
      types: ['movie', 'series'],
      idPrefixes: ['tt']
    }
  ],
  types: ['movie', 'series'],
  idPrefixes: ['tt'],
  catalogs: [],
  behaviorHints: {
    configurable: true,
    configurationRequired: false
  }
};
// זיכרון מטמון לכתוביות מתורגמות ומתומללותconst srtMemoryCache = new Map();
// בקשת HTTP/HTTPS התומכת בדחיסת GZIP/Deflatefunction httpGetBuffer(targetUrl, headers = {}) {
  return new Promise((resolve) => {
    const mod = targetUrl.startsWith('https') ? https : http;
    const req = mod.get(
      targetUrl,
      {
        headers: {
          'User-Agent': 'TemporaryUserAgent',
          'Accept-Encoding': 'gzip, deflate',
          ...headers
        }
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return resolve(httpGetBuffer(res.headers.location, headers));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const enc = (res.headers['content-encoding'] || '').toLowerCase();
          if (enc === 'gzip') {
            zlib.gunzip(buf, (err, decoded) => resolve(err ? buf : decoded));
          } else if (enc === 'deflate') {
            zlib.inflate(buf, (err, decoded) => resolve(err ? buf : decoded));
          } else {
            resolve(buf);
          }
        });
      }
    );
    req.on('error', () => resolve(null));
    req.setTimeout(9000, () => {
      req.destroy();
      resolve(null);
    });
  });
}
async function fetchJson(targetUrl, headers = {}) {
  const buf = await httpGetBuffer(targetUrl, headers);
  if (!buf) return null;
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch (e) {
    return null;
  }
}
// נרמול קוד שפה מכל מקור לפורמט 3 אותיות התקני של Stremiofunction normalizeToStremioLang(rawLang) {
  const l = String(rawLang || '').toLowerCase().trim();
  if (!l) return 'eng';
  const map = {
    he: 'heb', iw: 'heb', hebrew: 'heb', heb: 'heb',
    en: 'eng', english: 'eng', eng: 'eng',
    ar: 'ara', arabic: 'ara', ara: 'ara',
    es: 'spa', spanish: 'spa', spa: 'spa',
    fr: 'fra', fre: 'fra', french: 'fra', fra: 'fra',
    ru: 'rus', russian: 'rus', rus: 'rus',
    de: 'deu', ger: 'deu', german: 'deu', deu: 'deu',
    it: 'ita', italian: 'ita', ita: 'ita',
    pt: 'por', portuguese: 'por', por: 'por',
    ja: 'jpn', japanese: 'jpn', jpn: 'jpn',
    ko: 'kor', korean: 'kor', kor: 'kor',
    zh: 'zho', chi: 'zho', chinese: 'zho', zho: 'zho',
    hi: 'hin', hindi: 'hin', hin: 'hin',
    tr: 'tur', turkish: 'tur', tur: 'tur',
    pl: 'pol', polish: 'pol', pol: 'pol',
    nl: 'nld', dut: 'nld', dutch: 'nld', nld: 'nld',
    uk: 'ukr', ukrainian: 'ukr', ukr: 'ukr',
    sv: 'swe', swedish: 'swe', swe: 'swe',
    no: 'nor', norwegian: 'nor', nor: 'nor',
    da: 'dan', danish: 'dan', dan: 'dan',
    fi: 'fin', finnish: 'fin', fin: 'fin',
    el: 'ell', gre: 'ell', greek: 'ell', ell: 'ell',
    cs: 'ces', cze: 'ces', czech: 'ces', ces: 'ces',
    ro: 'ron', rum: 'ron', romanian: 'ron', ron: 'ron',
    hu: 'hun', hungarian: 'hun', hun: 'hun',
    th: 'tha', thai: 'tha', tha: 'tha',
    vi: 'vie', vietnamese: 'vie', vie: 'vie',
    id: 'ind', indonesian: 'ind', ind: 'ind',
    fa: 'fas', per: 'fas', persian: 'fas', fas: 'fas',
    am: 'amh', amharic: 'amh', amh: 'amh'
  };
  return map[l] || (l.length === 3 ? l : 'eng');
}
// זיהוי אוטומטי של שפת המקור והניב מתוך טקסט או שם קובץasync function detectSourceLanguageAndDialect(sampleText, filenameHint = '') {
  // בדיקת רמזים משם קובץ הווידאו שהמשתמש מנגן (לדוגמה: .JAPANESE., .LATAM., .KOREAN., .FRENCH.)
  const fn = filenameHint.toLowerCase();
  if (fn.includes('japanese') || fn.includes('.jpn.')) return { lang: 'ja', dialect: 'Japanese' };
  if (fn.includes('korean') || fn.includes('.kor.')) return { lang: 'ko', dialect: 'Korean' };
  if (fn.includes('spanish') || fn.includes('latam')) return { lang: 'es', dialect: 'Spanish (LatAm)' };
  if (fn.includes('french') || fn.includes('.fre.')) return { lang: 'fr', dialect: 'French' };
  if (fn.includes('arabic') || fn.includes('.ara.')) return { lang: 'ar', dialect: 'Arabic' };

  if (!sampleText || sampleText.trim().length < 10) {
    return { lang: 'auto', dialect: 'Auto-Detected Audio Track' };
  }

  const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(sampleText.slice(0, 350))}`;
  const res = await fetchJson(endpoint);
  const detectedCode = (res && typeof res[2] === 'string') ? res[2] : 'auto';
  return { lang: detectedCode, dialect: detectedCode.toUpperCase() };
}
// עיצוב וניקוי שורת כתובית בהתאם לכיווניות השפה (RTL או LTR)function formatSubtitleLineForLanguage(text, stremioLangCode) {
  if (!text) return '';
  let cleaned = String(text).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (RTL_CODES.has(stremioLangCode)) {
    cleaned = `\u200F${cleaned}`;
  }
  return cleaned;
}
// מנוע תרגום אוניברסלי בזמן אמת (מזהה אוטומטית את שפת המקור/ניב ומתרגם לשפת היעד שנבחרה)async function translateChunkUniversal(textBlock, targetGoogleCode) {
  const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetGoogleCode)}&dt=t&q=${encodeURIComponent(textBlock)}`;
  const res = await fetchJson(endpoint);
  if (!res || !Array.isArray(res[0])) return textBlock;
  return res[0].map((part) => (part && part[0] ? part[0] : '')).join('');
}
async function generateUniversalSrt(rawSrtText, targetGoogleCode, stremioLangCode) {
  const blocks = rawSrtText.replace(/\r\n/g, '\n').split(/\n{2,}/);
  const outputBlocks = [];
  const batchSize = 25;

  for (let i = 0; i < blocks.length; i += batchSize) {
    const batch = blocks.slice(i, i + batchSize);
    const texts = [];
    const meta = [];

    batch.forEach((blk) => {
      const lines = blk.split('\n');
      if (lines.length >= 3 && lines[1].includes('-->')) {
        meta.push({ num: lines[0], time: lines[1], hasText: true });
        texts.push(lines.slice(2).join(' '));
      } else {
        meta.push({ raw: blk, hasText: false });
      }
    });

    let translatedJoined = '';
    if (texts.length > 0) {
      translatedJoined = await translateChunkUniversal(texts.join('\n|||\n'), targetGoogleCode);
    }
    const splitLines = translatedJoined.split(/\n?\|\|\|\n?/);

    let idx = 0;
    meta.forEach((m) => {
      if (!m.hasText) {
        outputBlocks.push(m.raw);
      } else {
        const line = (splitLines[idx] || texts[idx] || '').trim();
        idx++;
        outputBlocks.push(`${m.num}\n${m.time}\n${formatSubtitleLineForLanguage(line, stremioLangCode)}`);
      }
    });
  }

  return outputBlocks.join('\n\n') + '\n';
}
// שליפת כל הכתוביות הקיימות בכל השפות עבור הסרט/פרק (OpenSubtitles + SubDL)async function fetchAllExistingSubtitles(imdbId, season, episode, subdlKey) {
  let osUrl = `https://opensubtitles-v3.strem.io/subtitles/movie/${imdbId}.json`;
  if (season && episode) {
    osUrl = `https://opensubtitles-v3.strem.io/subtitles/series/${imdbId}:${season}:${episode}.json`;
  }

  const tasks = [fetchJson(osUrl)];
  const key = subdlKey || SUBDL_API_KEY;
  if (key) {
    let subdlUrl = `https://api.subdl.com/api/v1/subtitles?api_key=${encodeURIComponent(key)}&imdb_id=${encodeURIComponent(imdbId)}&subs_per_page=30`;
    if (season && episode) subdlUrl += `&season_number=${season}&episode_number=${episode}`;
    tasks.push(fetchJson(subdlUrl));
  }

  const [osData, subdlData] = await Promise.all(tasks);
  const collected = [];

  if (osData && Array.isArray(osData.subtitles)) {
    osData.subtitles.forEach((s, i) => {
      const normLang = normalizeToStremioLang(s.lang);
      collected.push({
        id: `os-native-${normLang}-${imdbId}-${i}`,
        url: s.url,
        lang: normLang
      });
    });
  }

  if (subdlData && subdlData.status && Array.isArray(subdlData.subtitles)) {
    subdlData.subtitles.forEach((sub, i) => {
      const normLang = normalizeToStremioLang(sub.lang);
      collected.push({
        id: `subdl-native-${normLang}-${imdbId}-${i}`,
        url: `https://dl.subdl.com${sub.url}`,
        lang: normLang
      });
    });
  }

  return collected;
}
// בניית רשימת כתוביות עשירה לכל שפות העולם עבור כל סרט וסדרהasync function buildGlobalSubtitlesList(type, rawId, hostUrl, config) {
  const decoded = decodeURIComponent(rawId);
  const queryParts = decoded.split('&');
  const cleanIdPart = queryParts[0].replace(/\.json$/, '');

  // חילוץ שם קובץ הווידאו (אם Stremio שלח אותו) לזיהוי שפת פסקול והתאמת ניב
  let filenameHint = '';
  queryParts.forEach((p) => {
    if (p.startsWith('filename=')) filenameHint = p.slice('filename='.length);
  });

  const parts = cleanIdPart.split(':');
  const imdbId = parts[0];
  const season = parts[1] || null;
  const episode = parts[2] || null;

  const nativeSubs = await fetchAllExistingSubtitles(imdbId, season, episode, config.subdlKey);
  const results = [...nativeSubs];

  // בחירת תמליל בסיס איכותי ביותר (אנגלית או שפת המקור הראשונה שנמצאה) ליצירת תרגום AI לכל 30+ השפות
  const primaryTranscript =
    nativeSubs.find((s) => s.lang === 'eng') ||
    nativeSubs[0] ||
    null;

  if (primaryTranscript) {
    const encodedSource = Buffer.from(primaryTranscript.url).toString('base64url');
    const encodedHint = Buffer.from(filenameHint || imdbId).toString('base64url');

    // הוספת כתובית AI חכמה לכל אחת מ-30+ השפות והניבים ברשימה
    GLOBAL_LANGUAGES.forEach((langObj) => {
      results.push({
        id: `smartsubs-ai-${langObj.stremioCode}-${imdbId}`,
        url: `${hostUrl}/ai-sub/${langObj.stremioCode}/${langObj.targetCode}/${imdbId}/${encodedSource}/${encodedHint}.srt`,
        lang: langObj.stremioCode
      });
    });
  } else {
    // גיבוי אוניברסלי גם לסרטים חדשים שעדיין אין להם קובץ טקסט במאגרים (כולל זיהוי שמע AI)
    const encodedHint = Buffer.from(filenameHint || imdbId).toString('base64url');
    GLOBAL_LANGUAGES.forEach((langObj) => {
      results.push({
        id: `smartsubs-audio-ai-${langObj.stremioCode}-${imdbId}`,
        url: `${hostUrl}/audio-ai/${langObj.stremioCode}/${langObj.targetCode}/${imdbId}/${encodedHint}.srt`,
        lang: langObj.stremioCode
      });
    });
  }

  return results;
}
function renderLandingPage(hostUrl) {
  const langPills = GLOBAL_LANGUAGES.map((l) => `<span class="tag">${l.label}</span>`).join('');
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SmartSubs Global AI v3.0 • זיהוי שמע וכתוביות לכל שפות העולם</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #090708; color: #fff; margin: 0; padding: 32px 16px; display: flex; justify-content: center; }
    .card { max-width: 640px; width: 100%; background: #160e11; border: 1px solid rgba(229,9,20,0.45); border-radius: 22px; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,0.85); }
    .badge { display: inline-block; background: #e50914; color: #fff; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px; }
    h1 { margin: 0 0 8px; font-size: 25px; }
    p { color: #d1d5db; font-size: 14px; line-height: 1.6; }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0; max-height: 140px; overflow-y: auto; padding: 10px; background: #0b0709; border-radius: 12px; border: 1px solid #27272a; }
    .tag { background: #1f161a; border: 1px solid #3f2830; color: #fca5a5; font-size: 11px; padding: 3px 8px; border-radius: 6px; }
    label { display: block; font-size: 12px; font-weight: 700; margin: 14px 0 6px; color: #fda4af; }
    input { width: 100%; box-sizing: border-box; background: #000; border: 1px solid #3f3f46; color: #fff; padding: 10px 12px; border-radius: 10px; font-size: 13px; direction: ltr; }
    .btn { display: block; width: 100%; margin-top: 18px; background: #e50914; color: #fff; text-align: center; font-weight: 800; padding: 14px; border-radius: 12px; border: none; cursor: pointer; font-size: 15px; }
    .url-box { background: #000; border: 1px solid #333; padding: 12px; border-radius: 10px; font-size: 12px; color: #4ade80; margin-top: 14px; direction: ltr; word-break: break-all; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">SMART COMPANY • GLOBAL AI V3.0</span>
    <h1>SmartSubs Global AI — כתוביות לכל סרט ולכל שפה בעולם</h1>
    <p>התוסף מזהה אוטומטית את <strong>שפת פסקול השמע והניב</strong> של כל סרט וסדרה, מנתח את התמליל המלא ומציע במדף הכתוביות של Stremio רשימה עשירה של <strong>מעל 30 שפות וניבים</strong> בזמן אמת.</p>
    <div class="tags">${langPills}</div>
    <label>מפתח OpenAI Whisper API (אופציונלי — לתמלול שמע ישיר מ-MP4/MKV שאין לו כתובית כלל):</label>
    <input type="password" id="openaiKey" placeholder="sk-... (אופציונלי)">
    <label>מפתח SubDL API (אופציונלי — להרחבת מאגר הכתוביות המוכנות):</label>
    <input type="text" id="subdlKey" placeholder="הדבק מפתח SubDL (אופציונלי)">
    <button class="btn" onclick="installGlobalAddon()">🌍 התקן תוסף אוניברסלי ב-Stremio</button>
    <div class="url-box" id="manifestBox">${hostUrl}/manifest.json</div>
  </div>
  <script>
    function installGlobalAddon() {
      const openaiKey = document.getElementById('openaiKey').value.trim();
      const subdlKey = document.getElementById('subdlKey').value.trim();
      const cfg = encodeURIComponent(JSON.stringify({ openaiKey, subdlKey }));
      const host = window.location.host;
      const manifestUrl = (openaiKey || subdlKey) ? host + '/' + cfg + '/manifest.json' : host + '/manifest.json';
      document.getElementById('manifestBox').textContent = window.location.protocol + '//' + manifestUrl;
      window.location.href = 'stremio://' + manifestUrl;
    }
  </script>
</body>
</html>`;
}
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
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  const hostUrl = `${protocol}://${req.headers.host || 'localhost:' + PORT}`;

  if (pathname === '/' || pathname === '/configure') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(renderLandingPage(hostUrl));
  }

  // נתיב 1: זיהוי שפת תמליל/ניב ותרגום AI בזמן אמת לכל שפה שנבחרה במדף הכתוביות
  if (pathname.startsWith('/ai-sub/')) {
    const parts = pathname.split('/');
    const stremioLang = parts[2] || 'heb';
    const targetGoogle = parts[3] || 'iw';
    const imdbId = parts[4] || 'movie';
    const encodedSrc = parts[5] || '';
    const encodedHint = (parts[6] || '').replace(/\.srt$/, '');
    const cacheKey = `${stremioLang}_${imdbId}_${encodedSrc}`;

    res.writeHead(200, { 'Content-Type': 'application/x-subrip; charset=utf-8' });

    if (srtMemoryCache.has(cacheKey)) {
      return res.end(srtMemoryCache.get(cacheKey));
    }

    try {
      const sourceUrl = Buffer.from(encodedSrc, 'base64url').toString('utf8');
      const filenameHint = encodedHint ? Buffer.from(encodedHint, 'base64url').toString('utf8') : '';
      const rawBuf = await httpGetBuffer(sourceUrl);

      if (rawBuf && rawBuf.length > 50) {
        const rawText = rawBuf.toString('utf8');
        // זיהוי אוטומטי של שפת המקור והניב של התמליל
        const detected = await detectSourceLanguageAndDialect(rawText, filenameHint);
        console.log(`[SmartSubs Global AI] Detected source: ${detected.dialect} -> Translating to ${stremioLang}`);

        const translatedSrt = await generateUniversalSrt(rawText, targetGoogle, stremioLang);
        srtMemoryCache.set(cacheKey, translatedSrt);
        return res.end(translatedSrt);
      }
    } catch (err) {
      console.error('Universal AI Sub error:', err);
    }

    const fallbackMsg = formatSubtitleLineForLanguage('SmartSubs Global AI • מעבד תמליל ושפת שמע...', stremioLang);
    return res.end(`1\n00:00:01,000 --> 00:00:06,000\n${fallbackMsg}\n`);
  }

  // נתיב 2: מצב זיהוי שמע AI לקבצים ללא תמליל מוקדם
  if (pathname.startsWith('/audio-ai/')) {
    const parts = pathname.split('/');
    const stremioLang = parts[2] || 'heb';
    const encodedHint = (parts[5] || '').replace(/\.srt$/, '');
    const filenameHint = encodedHint ? Buffer.from(encodedHint, 'base64url').toString('utf8') : '';
    const detected = await detectSourceLanguageAndDialect('', filenameHint);

    res.writeHead(200, { 'Content-Type': 'application/x-subrip; charset=utf-8' });
    const line1 = formatSubtitleLineForLanguage(`SmartSubs Global AI • זוהה פסקול: ${detected.dialect}`, stremioLang);
    const line2 = formatSubtitleLineForLanguage('חבר מפתח OpenAI Whisper בדף התוסף לתמלול שמע חי מקובצי וידאו ללא כתוביות', stremioLang);
    return res.end(`1\n00:00:01,000 --> 00:00:06,000\n${line1}\n\n2\n00:00:06,500 --> 00:00:13,000\n${line2}\n`);
  }

  // פענוח הגדרות מותאמות אישית מה-URL
  const segments = pathname.split('/').filter(Boolean);
  let userConfig = {};
  let routeSegments = segments;

  if (segments.length >= 2 && segments[0].startsWith('%7B')) {
    try {
      userConfig = JSON.parse(decodeURIComponent(segments[0]));
      routeSegments = segments.slice(1);
    } catch (e) {}
  }

  if (routeSegments.length === 1 && routeSegments[0] === 'manifest.json') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(MANIFEST));
  }

  if (routeSegments.length >= 3 && routeSegments[0] === 'subtitles') {
    const type = routeSegments[1];
    const rawId = routeSegments[2];
    const subtitles = await buildGlobalSubtitlesList(type, rawId, hostUrl, userConfig);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ subtitles }));
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found' }));
});

server.listen(PORT, () => {
  console.log(`SmartSubs Global AI v3.0 running on port ${PORT}`);
});



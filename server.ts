import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface CompactAyah {
  n: number;
  ns: number;
  sn: number;
  t: string;
  sj: boolean;
}

interface CompactPage {
  page: number;
  juz: number;
  hizb: number;
  hizbQuarter: number;
  ayahs: CompactAyah[];
}

interface SurahSummary {
  number: number;
  name: string;
  englishName: string;
  numberOfAyahs: number;
  revelationType: string;
  startPage: number;
}

interface CompactQuranBundle {
  surahs: SurahSummary[];
  pages: Record<string, CompactPage>;
}

let localBundleCache: CompactQuranBundle | null = null;

function getLocalQuranBundle(): CompactQuranBundle {
  if (localBundleCache) return localBundleCache;
  const bundlePath = path.resolve(__dirname, 'public', 'data', 'quran-uthmani.json');
  const raw = fs.readFileSync(bundlePath, 'utf-8');
  localBundleCache = JSON.parse(raw) as CompactQuranBundle;
  return localBundleCache;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/time', (_req, res) => {
    res.json({ nowMs: Date.now() });
  });

  app.get('/api/quran/surahs', (_req, res) => {
    try {
      const bundle = getLocalQuranBundle();
      return res.json({ surahs: bundle.surahs });
    } catch {
      return res.status(500).json({ error: 'تعذر قراءة فهرس السور المحلي' });
    }
  });

  app.get('/api/quran/page/:page', (req, res) => {
    const pageNum = Number.parseInt(req.params.page, 10);
    if (!Number.isFinite(pageNum) || pageNum < 1 || pageNum > 604) {
      return res.status(400).json({ error: 'رقم الصفحة يجب أن يكون بين 1 و 604' });
    }

    try {
      const bundle = getLocalQuranBundle();
      const rawPage = bundle.pages[String(pageNum)];
      if (!rawPage) {
        return res.status(404).json({ error: 'لم يتم العثور على الصفحة المطلوبة' });
      }

      const surahLookup = new Map<number, SurahSummary>();
      for (const s of bundle.surahs) {
        surahLookup.set(s.number, s);
      }

      const surahMap = new Map<
        number,
        { number: number; name: string; revelationType: string; numberOfAyahs: number }
      >();

      const reciter = req.query.reciter === 'luhaidan' ? 'luhaidan' : 'basfar';
      const ayahs = rawPage.ayahs.map((a) => {
        const surahMeta = surahLookup.get(a.sn);
        const surahName = surahMeta?.name ?? `سورة ${a.sn}`;
        if (!surahMap.has(a.sn)) {
          surahMap.set(a.sn, {
            number: a.sn,
            name: surahName,
            revelationType: surahMeta?.revelationType ?? 'Meccan',
            numberOfAyahs: surahMeta?.numberOfAyahs ?? 0,
          });
        }
        const padded = String(a.sn).padStart(3, '0');
        const audioUrl =
          reciter === 'basfar'
            ? `https://cdn.mp3quran.net/audio/abdullah-basfar/r1/${padded}.mp3`
            : `https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1/${padded}.mp3`;
        return {
          number: a.n,
          numberInSurah: a.ns,
          text: a.t,
          surahNumber: a.sn,
          surahName,
          sajda: a.sj,
          audioUrl,
        };
      });

      return res.json({
        page: rawPage.page,
        juz: rawPage.juz,
        hizb: rawPage.hizb,
        hizbQuarter: rawPage.hizbQuarter,
        surahs: Array.from(surahMap.values()),
        ayahs,
      });
    } catch {
      return res.status(500).json({ error: 'تعذر قراءة صفحة المصحف المحلية' });
    }
  });

  app.get('/api/quran/timings', (_req, res) => {
    try {
      const timingsPath = path.resolve(__dirname, 'public', 'data', 'ayah-timings.json');
      if (!fs.existsSync(timingsPath)) {
        return res.status(404).json({ error: 'ملف توقيت الآيات غير متوفر' });
      }
      res.setHeader('Cache-Control', 'public, max-age=604800');
      return res.sendFile(timingsPath);
    } catch {
      return res.status(500).json({ error: 'تعذر قراءة ملف توقيت الآيات' });
    }
  });

  app.get('/api/download-zip', (_req, res) => {
    const zipPath = path.resolve(__dirname, 'exports', 'natuhadda-app.zip');
    if (!fs.existsSync(zipPath)) {
      return res.status(404).json({ error: 'ملف الحزمة غير متوفر حاليًا' });
    }
    return res.download(zipPath, 'natuhadda-quran-app.zip');
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code
          .replace(
            'ws.send(JSON.stringify(data));',
            'if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));'
          )
          .replace('await wsTransport.connect(handlers);', 'return;');
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

startServer();

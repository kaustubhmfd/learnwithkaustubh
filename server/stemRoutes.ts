/**
 * Minimal, zero-configuration Express routes for Stem Separator & Audio Studio.
 *
 * AI stem separation runs 100% client-side in the browser via ONNX Runtime Web
 * (WebGPU / WebAssembly) with Meta HTDemucs v4 — no API keys, Replicate tokens,
 * or environment variables are required.
 *
 * Server endpoints:
 *  - GET  /api/stems/status      -> Reports whether server-side MP3 encoding is available
 *  - POST /api/stems/convert-mp3 -> Encodes uploaded 16-bit PCM WAV bytes into real
 *                                   192 kbps MP3 via local ffmpeg (`libmp3lame`, `shell: false`)
 */

import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const MAX_MP3_INPUT_BYTES = 120 * 1024 * 1024;
const TEMP_ROOT = path.resolve(os.tmpdir(), 'lwk-audio-export');
fs.mkdirSync(TEMP_ROOT, { recursive: true });

function hasBinary(name: string): boolean {
  try {
    execFileSync('which', [name], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const FFMPEG_AVAILABLE = hasBinary('ffmpeg');

function sanitizeExportName(raw: string): string {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // keep raw
  }
  const base = path.basename(decoded).replace(/[\r\n\t\0]/g, '').trim();
  const stripped = base.replace(/\.[^.]+$/, '');
  return stripped.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 64) || 'export';
}

function streamBodyToFile(req: Request, destPath: string, maxBytes: number): Promise<number> {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    let settled = false;
    const ws = fs.createWriteStream(destPath);

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      ws.destroy();
      try {
        fs.rmSync(destPath, { force: true });
      } catch {
        // ignore
      }
      reject(err);
    };

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > maxBytes) {
        req.pause();
        fail(new Error('Audio payload exceeds the 120 MB MP3 conversion limit.'));
        return;
      }
      if (!ws.write(chunk)) {
        req.pause();
        ws.once('drain', () => req.resume());
      }
    });

    req.on('end', () => {
      if (settled) return;
      ws.end(() => {
        settled = true;
        resolve(bytes);
      });
    });

    req.on('error', fail);
    ws.on('error', fail);
  });
}

export function createStemRouter(): express.Router {
  const router = express.Router();

  router.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/status', (_req: Request, res: Response) => {
    res.json({
      ffmpegMp3Available: FFMPEG_AVAILABLE,
    });
  });

  router.post('/convert-mp3', async (req: Request, res: Response) => {
    if (!FFMPEG_AVAILABLE) {
      res.status(503).json({
        error: 'ffmpeg is not available on this server. Export as lossless WAV instead.',
      });
      return;
    }

    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > MAX_MP3_INPUT_BYTES) {
      res.status(413).json({ error: 'Audio payload exceeds the 120 MB MP3 conversion limit.' });
      return;
    }

    const safeOutName = sanitizeExportName(String(req.headers['x-export-filename'] || 'export'));
    const tempId = crypto.randomUUID();
    const tempWav = path.join(TEMP_ROOT, `mp3-${tempId}.wav`);
    const tempMp3 = path.join(TEMP_ROOT, `mp3-${tempId}.mp3`);

    const cleanup = () => {
      try {
        fs.rmSync(tempWav, { force: true });
        fs.rmSync(tempMp3, { force: true });
      } catch {
        // ignore
      }
    };

    try {
      const bytes = await streamBodyToFile(req, tempWav, MAX_MP3_INPUT_BYTES);
      if (bytes < 44) {
        cleanup();
        res.status(400).json({ error: 'Invalid WAV payload for MP3 encoding.' });
        return;
      }

      const fd = fs.openSync(tempWav, 'r');
      const sig = Buffer.alloc(12);
      fs.readSync(fd, sig, 0, 12, 0);
      fs.closeSync(fd);
      if (
        sig.subarray(0, 4).toString('ascii') !== 'RIFF' ||
        sig.subarray(8, 12).toString('ascii') !== 'WAVE'
      ) {
        cleanup();
        res.status(415).json({ error: 'MP3 encoder expects a valid RIFF/WAVE input.' });
        return;
      }

      await new Promise<void>((resolve, reject) => {
        const proc = spawn(
          'ffmpeg',
          [
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-i',
            tempWav,
            '-codec:a',
            'libmp3lame',
            '-b:a',
            '192k',
            '-ar',
            '44100',
            tempMp3,
          ],
          { shell: false }
        );
        let stderr = '';
        proc.stderr.on('data', (c: Buffer) => {
          stderr += c.toString('utf8');
        });
        proc.on('error', reject);
        proc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(stderr.slice(-200) || `ffmpeg exited with code ${code}`));
        });
      });

      const stat = fs.statSync(tempMp3);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', `attachment; filename="${safeOutName}.mp3"`);

      const stream = fs.createReadStream(tempMp3);
      stream.on('end', cleanup);
      stream.on('error', cleanup);
      res.on('close', cleanup);
      stream.pipe(res);
    } catch (err) {
      cleanup();
      res.status(500).json({
        error: err instanceof Error ? err.message : 'MP3 conversion failed.',
      });
    }
  });

  return router;
}

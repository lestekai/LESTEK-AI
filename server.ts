import express from 'express';
import cors from 'cors';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import * as Sentry from '@sentry/node';

Sentry.init({
  dsn: process.env.SENTRY_DSN || "",
  tracesSampleRate: 1.0,
});

const app = express();
const port = 3000;

app.use(cors());
app.use(express.json());

// API route for Gemini
app.post('/api/gemini/generate-workout-async', async (req, res) => {
  try {
    const { requestId, userId, questionnaireData } = req.body;
    const authHeader = req.headers['authorization'] || '';
    const idToken = authHeader.replace(/^Bearer\s+/i, '');
    const customHeaderKey = req.headers['x-gemini-key'] || req.headers['X-Gemini-Key'] || '';
    const apiKey = (typeof customHeaderKey === 'string' && customHeaderKey.trim() !== '')
      ? customHeaderKey
      : process.env.GEMINI_API_KEY || '';

    res.json({ ok: true, requestId });

    const { processWorkoutGeneration } = await import('./lib/workoutGeneratorBackend');
    processWorkoutGeneration(requestId, userId, idToken, questionnaireData, apiKey).catch(err => {
      console.error("[Workout Generator Backend Error]:", err);
    });
  } catch (err: any) {
    console.error("Error in generate-workout-async route:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'Error processing workout generation' });
    }
  }
});

app.post('/api/gemini/generate', async (req, res) => {
  try {
    const { prompt, model, systemInstruction, responseMimeType, imageBase64, imageMimeType } = req.body;
    
    const customHeaderKey = req.headers['x-gemini-key'] || req.headers['X-Gemini-Key'] || '';
    const apiKey = (typeof customHeaderKey === 'string' && customHeaderKey.trim() !== '')
      ? customHeaderKey
      : process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'API KEY ausente para o serviço do Gemini.' });
    }

    const ai = new GoogleGenAI({ 
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' }
      }
    });

    let config: any = {};
    if (systemInstruction) config.systemInstruction = systemInstruction;
    if (responseMimeType) config.responseMimeType = responseMimeType;
    
    const requestModel = model || "gemini-4-hydrogen";
    
    const candidateModels = Array.from(new Set([
      requestModel,
      "gemini-4-hydrogen",
      "gemini-3.1-flash-lite",
      "gemini-2.5-flash"
    ]));

    const contentsPayload = imageBase64 && imageMimeType
      ? {
          parts: [
            { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
            { text: prompt }
          ]
        }
      : prompt;

    let responseText = "";
    let lastError: any = null;

    for (const curModel of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model: curModel,
          contents: contentsPayload,
          config
        });
        if (response?.text) {
          responseText = response.text;
          break;
        }
      } catch (err: any) {
        console.warn(`[Gemini Server] Modelo '${curModel}' falhou/limite atingido: ${err?.message || err}`);
        lastError = err;
      }
    }
    
    if (responseText) {
      res.json({ text: responseText });
    } else {
      res.status(500).json({ error: lastError?.message || 'Serviço de IA indisponível no momento. Tente novamente em instantes.' });
    }
  } catch (error: any) {
    console.error('Server Gemini Error:', error);
    res.status(500).json({ error: error.message || 'Error processing request' });
  }
});

import fs from 'fs';

const staticDir = fs.existsSync(path.join(__dirname, 'index.html'))
  ? __dirname
  : path.join(__dirname, 'dist');

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// Serve static files from the Vite build output
app.use(express.static(staticDir));

// SPA fallback: any other route should return index.html (Express 5 requires regex instead of '*')
app.get(/.*/, (_req, res) => {
  res.sendFile(path.join(staticDir, 'index.html'));
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});

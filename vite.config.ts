import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import tailwindcss from '@tailwindcss/postcss'
import path from 'path'
import url from 'url'
import fs from 'fs'

async function getRequestBody(req: any): Promise<string> {
  // If request already has parsed body, use it
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return req.body;
    }
    return JSON.stringify(req.body);
  }

  return new Promise((resolve) => {
    let bodyData = '';
    const onData = (chunk: any) => {
      bodyData += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    };
    const onEnd = () => {
      req.off('data', onData);
      req.off('end', onEnd);
      resolve(bodyData.trim());
    };
    const onError = (err: any) => {
      console.error('Error reading request body:', err);
      req.off('data', onData);
      req.off('end', onEnd);
      resolve(bodyData.trim());
    };
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
    
    // Safety timeout to prevent hanging
    setTimeout(() => {
      onEnd();
    }, 5000);
  });
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  
  // Set GEMINI_API_KEY from env or fallback to system process.env so our custom middleware has it
  const apiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (apiKey) {
    process.env.GEMINI_API_KEY = apiKey;
  }

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        manifestFilename: 'manifest.json',
        includeAssets: [
          'logo.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Evolux',
          short_name: 'Evolux',
          description: 'Sistema pessoal de treinos, missões diárias, finanças e Coach IA',
          theme_color: '#02040a',
          background_color: '#02040a',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Lançamento Rápido (Finanças)',
              short_name: 'Finanças',
              url: '/finance',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Treino de Hoje',
              short_name: 'Treinos',
              url: '/workouts',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Nova Tarefa & Foco',
              short_name: 'Tarefas',
              url: '/tasks?new=1',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/health$/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'evolux-api-middleware',
        configureServer(server) {
          // Global middleware
          server.middlewares.use((req, res, next) => {
            const rawUrl = req.originalUrl || req.url || '';
            
            if (rawUrl.toLowerCase() === '/health') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true }));
              return;
            }
            next();
          });

          server.middlewares.use((req, res, next) => {
            const rawUrl = req.originalUrl || req.url || '';
            const lowercaseUrl = rawUrl.toLowerCase();
            
            if (lowercaseUrl.includes('/api/gemini/generate-workout-async')) {
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Gemini-Key, X-Gemini-Api-Key');
              res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');

              if (req.method === 'OPTIONS') {
                res.statusCode = 204;
                res.end();
                return;
              }

              if (req.method === 'POST') {
                (async () => {
                  try {
                    const body = await getRequestBody(req);
                    const { requestId, userId, questionnaireData } = JSON.parse(body || '{}');
                    const authHeader = req.headers['authorization'] || '';
                    const idToken = authHeader.replace(/^Bearer\s+/i, '');
                    const customHeaderKey = req.headers['x-gemini-key'] || req.headers['X-Gemini-Key'] || '';
                    const apiKey = process.env.GEMINI_API_KEY || (typeof customHeaderKey === 'string' && customHeaderKey.trim() !== '' ? customHeaderKey : (process.env.NEXT_PUBLIC_GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || ''));

                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ ok: true, requestId }));

                    const { processWorkoutGeneration } = await import('./lib/workoutGeneratorBackend');
                    processWorkoutGeneration(requestId, userId, idToken, questionnaireData, apiKey).catch(console.error);
                  } catch (err: any) {
                    console.error('Vite Workout Generator Middleware Error:', err);
                    if (!res.headersSent) {
                      res.statusCode = 500;
                      res.setHeader('Content-Type', 'application/json');
                      res.end(JSON.stringify({ error: err.message || 'Error processing async workout generation' }));
                    }
                  }
                })();
                return;
              }
            }

            if (lowercaseUrl.includes('/api/gemini/generate') && !lowercaseUrl.includes('generate-workout-async')) {
              // Set CORS headers
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Gemini-Key, X-Gemini-Api-Key');
              res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');

              if (req.method === 'OPTIONS') {
                res.statusCode = 204;
                res.end();
                return;
              }

              if (req.method === 'POST') {
                (async () => {
                  try {
                    const body = await getRequestBody(req);
                    console.log('Gemini request body received, length:', body.length);
                    
                    if (!body) {
                      throw new Error('Empty request body received.');
                    }

                    const { prompt, model, systemInstruction, responseMimeType, imageBase64, imageMimeType } = JSON.parse(body);
                    
                    const customHeaderKey = req.headers['x-gemini-key'] || req.headers['X-Gemini-Key'] || '';
                    const apiKey = process.env.GEMINI_API_KEY || (typeof customHeaderKey === 'string' && customHeaderKey.trim() !== '' ? customHeaderKey : (process.env.NEXT_PUBLIC_GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || ''));

                    if (!apiKey || apiKey.trim() === '') {
                      console.error('Gemini error: API Key missing in process.env and request headers');
                      res.statusCode = 500;
                      res.setHeader('Content-Type', 'application/json');
                      res.end(JSON.stringify({ error: 'API KEY ausente para o serviço do Gemini.' }));
                      return;
                    }
                    
                    const { GoogleGenAI } = await import('@google/genai');
                    const ai = new GoogleGenAI({ 
                      apiKey: apiKey.trim(),
                      httpOptions: {
                        headers: {
                          'User-Agent': 'aistudio-build',
                        }
                      }
                    });
                    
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

                    let text = "";
                    let lastError: any = null;

                    for (const curModel of candidateModels) {
                      const isGemini4 = curModel.startsWith('gemini-4');
                      const config: any = isGemini4 ? {} : { temperature: 0.2 };
                      if (systemInstruction) config.systemInstruction = systemInstruction;
                      if (responseMimeType) config.responseMimeType = responseMimeType;

                      try {
                        const response = await ai.models.generateContent({
                          model: curModel,
                          contents: contentsPayload,
                          config
                        });
                        if (response?.text) {
                          text = response.text;
                          break;
                        }
                      } catch (genError: any) {
                        console.warn(`[Vite Middleware] Modelo '${curModel}' falhou:`, genError.message || genError);
                        lastError = genError;
                      }
                    }

                    if (!text) {
                      throw lastError || new Error('Nenhuma resposta gerada pelos modelos Gemini.');
                    }
                    
                    console.log('Gemini response successful, text length:', text.length);
                    
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ text }));
                  } catch (error: any) {
                    console.error('Vite Gemini Middleware Error:', error);
                    res.statusCode = 500;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ error: error.message || 'Error processing request' }));
                  }
                })();
                return;
              }
            }
            
            next();
          });
        }
      }
    ],
    css: {
      postcss: {
        plugins: [
          tailwindcss(),
        ],
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
    },
  };
})

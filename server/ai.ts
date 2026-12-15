import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { Libro } from '../src/types/bookstore.ts';

export const AI_MODEL_ID = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface AiRecommendationOutput {
  intencion_detectada: string;
  respuesta_resumen: string;
  recomendaciones: Array<{
    libro_id: number;
    puntaje_relevancia: number;
    justificacion: string;
  }>;
}

async function callWithTransientRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
    }
  }
  throw lastErr;
}

export async function generateBookRecommendations(
  promptUsuario: string,
  catalogBooks: Libro[],
  preferenciasCliente?: string
): Promise<{ result: AiRecommendationOutput; latencyMs: number }> {
  const ai = getAiClient();
  const startedAt = Date.now();

  const compactCatalog = catalogBooks.map((b) => ({
    libro_id: b.id,
    titulo: b.titulo,
    autor: b.autor_nombre,
    categoria: b.categoria_nombre,
    anio: b.anio_publicacion,
    precio: b.precio,
    stock: b.stock,
    etiquetas_ia: b.etiquetas_ia,
    audiencia_objetivo: b.audiencia_objetivo,
    sinopsis: b.sinopsis,
  }));

  const contextBlock = preferenciasCliente
    ? `Preferencias históricas del lector: ${preferenciasCliente}\n`
    : '';

  const fullPrompt = `${contextBlock}Consulta del cliente: "${promptUsuario}"

Catálogo real disponible en Nota al Pie (útiles escolares, libros, juguetes didácticos, arte, mochilas y música):
${JSON.stringify(compactCatalog, null, 2)}

Instrucciones:
1. Selecciona entre 1 y 3 artículos EXISTENTES del catálogo anterior que mejor respondan a lo que busca el cliente (priorizando artículos con stock > 0).
2. Usa únicamente valores de "libro_id" presentes en el catálogo proporcionado. Nunca inventes productos.
3. Asigna un "puntaje_relevancia" entero de 1 a 100 según la afinidad con el pedido.
4. Escribe una "justificacion" breve y práctica en español explicando por qué el artículo (útil escolar, libro o juguete) responde a la consulta.`;

  const response = await callWithTransientRetry(() =>
    ai.models.generateContent({
      model: AI_MODEL_ID,
      contents: fullPrompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Eres el asesor experto de Nota al Pie (útiles escolares, libros, juguetes didácticos, papelería y música). Respondes exclusivamente en español con JSON válido ajustado al esquema solicitado, manteniendo precisión estricta sobre los IDs del catálogo real.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intencion_detectada: {
              type: Type.STRING,
              description: 'Etiqueta breve que resume la intención de búsqueda o tema principal del lector.',
            },
            respuesta_resumen: {
              type: Type.STRING,
              description: 'Explicación editorial de 1 a 2 oraciones sobre el criterio de selección aplicado.',
            },
            recomendaciones: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  libro_id: {
                    type: Type.INTEGER,
                    description: 'ID exacto del libro en la tabla libros.',
                  },
                  puntaje_relevancia: {
                    type: Type.INTEGER,
                    description: 'Puntaje de afinidad entre 1 y 100.',
                  },
                  justificacion: {
                    type: Type.STRING,
                    description: 'Argumento literario o temático que vincula la obra con la consulta.',
                  },
                },
                required: ['libro_id', 'puntaje_relevancia', 'justificacion'],
              },
            },
          },
          required: ['intencion_detectada', 'respuesta_resumen', 'recomendaciones'],
        },
      },
    })
  );

  const latencyMs = Date.now() - startedAt;
  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as AiRecommendationOutput;

  const validIds = new Set(catalogBooks.map((b) => b.id));
  const sanitizedRecs = (parsed.recomendaciones ?? [])
    .filter((r) => validIds.has(Number(r.libro_id)))
    .slice(0, 3)
    .map((r) => ({
      libro_id: Number(r.libro_id),
      puntaje_relevancia: Math.max(1, Math.min(100, Math.round(Number(r.puntaje_relevancia) || 75))),
      justificacion: String(r.justificacion || 'Obra afín al tema consultado dentro del catálogo actual.'),
    }));

  return {
    result: {
      intencion_detectada: parsed.intencion_detectada || 'Consulta literaria general',
      respuesta_resumen: parsed.respuesta_resumen || 'Selección curada según afinidad temática y disponibilidad en catálogo.',
      recomendaciones: sanitizedRecs,
    },
    latencyMs,
  };
}

export interface BookEnrichmentOutput {
  etiquetas_ia: string;
  audiencia_objetivo: string;
  sinopsis_sugerida: string;
}

export async function enrichBookMetadata(input: {
  titulo: string;
  autor: string;
  categoria: string;
  sinopsis?: string;
}): Promise<BookEnrichmentOutput> {
  const ai = getAiClient();

  const prompt = `Analiza los siguientes datos de un artículo de librería (útil escolar, libro, juguete didáctico, papelería o música) para incorporarlo al catálogo de Nota al Pie:
- Nombre del artículo: ${input.titulo}
- Marca / Autor: ${input.autor}
- Categoría: ${input.categoria}
- Descripción actual: ${input.sinopsis?.trim() || 'No provista (generar una descripción comercial clara y sobria)'}

Genera etiquetas de búsqueda separadas por comas, el público recomendado y una descripción concisa en español.`;

  const response = await callWithTransientRetry(() =>
    ai.models.generateContent({
      model: AI_MODEL_ID,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Eres catalogador comercial profesional de una librería integral (útiles escolares, libros, juguetes y papelería). Devuelve metadatos precisos en español en el formato JSON especificado.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            etiquetas_ia: {
              type: Type.STRING,
              description: '4 o 5 palabras clave temáticas en minúscula separadas por comas.',
            },
            audiencia_objetivo: {
              type: Type.STRING,
              description: 'Descripción breve del perfil de comprador ideal (máximo 12 palabras).',
            },
            sinopsis_sugerida: {
              type: Type.STRING,
              description: 'Descripción comercial clara y atractiva de 1 a 2 oraciones.',
            },
          },
          required: ['etiquetas_ia', 'audiencia_objetivo', 'sinopsis_sugerida'],
        },
      },
    })
  );

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as BookEnrichmentOutput;

  return {
    etiquetas_ia: parsed.etiquetas_ia || '',
    audiencia_objetivo: parsed.audiencia_objetivo || '',
    sinopsis_sugerida: parsed.sinopsis_sugerida || input.sinopsis || '',
  };
}

export interface AdminAnalyticsOutput {
  respuesta: string;
  metricas_clave: Array<{
    etiqueta: string;
    valor: string;
  }>;
  sugerencias_seguimiento: string[];
}

export async function answerAdminAnalyticsQuestion(input: {
  question: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  analyticsContext: Record<string, unknown>;
}): Promise<AdminAnalyticsOutput> {
  const ai = getAiClient();

  const recentHistory = (input.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Administrador' : 'Asistente'}: ${m.text}`)
    .join('\n');

  const prompt = `${recentHistory ? `Historial reciente de la conversación:\n${recentHistory}\n\n` : ''}Pregunta actual del administrador: "${input.question}"

Datos reales actualizados de la librería (JSON):
${JSON.stringify(input.analyticsContext, null, 2)}

Instrucciones:
1. Responde de forma clara, directa y útil en español rioplatense neutro usando únicamente los datos reales proporcionados arriba.
2. Si preguntan por el artículo más vendido, ranking de ventas, facturación, métodos de pago, stock bajo/agotado (de útiles, libros, juguetes, etc.), movimientos recientes o pedidos por encargo, cita los nombres, cantidades e importes exactos en pesos ($).
3. Nunca inventes cifras ni artículos que no figuren en los datos. Si no hay datos suficientes para responder un punto específico, acláralo con transparencia.
4. Incluye entre 0 y 4 métricas clave resumidas ("etiqueta" y "valor") que ayuden a leer el resultado de un vistazo, y 2 o 3 sugerencias breves de seguimiento relevantes para el administrador.`;

  const response = await callWithTransientRetry(() =>
    ai.models.generateContent({
      model: AI_MODEL_ID,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Eres el asistente de gestión comercial e inventario de Nota al Pie (artículos escolares, libros, juguetes didácticos, papelería y música). Respondes exclusivamente preguntas de administración sobre ventas, productos más vendidos, stock, recaudación y pedidos de clientes usando los datos reales del negocio.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            respuesta: {
              type: Type.STRING,
              description: 'Respuesta clara y directa en español basada únicamente en los datos reales del negocio.',
            },
            metricas_clave: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  etiqueta: {
                    type: Type.STRING,
                    description: 'Nombre breve del dato o indicador (ej. Libro más vendido, Unidades vendidas).',
                  },
                  valor: {
                    type: Type.STRING,
                    description: 'Valor exacto del indicador en pesos cuando sea un importe (ej. 4 unidades, $ 110.000).',
                  },
                },
                required: ['etiqueta', 'valor'],
              },
            },
            sugerencias_seguimiento: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 o 3 preguntas cortas de seguimiento útiles para gestión.',
            },
          },
          required: ['respuesta', 'metricas_clave', 'sugerencias_seguimiento'],
        },
      },
    })
  );

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as AdminAnalyticsOutput;

  return {
    respuesta: String(parsed.respuesta || 'No pude resumir la consulta con los datos actuales.'),
    metricas_clave: Array.isArray(parsed.metricas_clave)
      ? parsed.metricas_clave.slice(0, 4).map((m) => ({
          etiqueta: String(m.etiqueta ?? ''),
          valor: String(m.valor ?? ''),
        }))
      : [],
    sugerencias_seguimiento: Array.isArray(parsed.sugerencias_seguimiento)
      ? parsed.sugerencias_seguimiento.slice(0, 3).map((s) => String(s))
      : [],
  };
}


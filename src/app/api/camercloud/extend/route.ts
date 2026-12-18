// dnie-web-test/src/app/api/camercloud/extend/route.ts
import { NextRequest, NextResponse } from 'next/server';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = (process.env.CAMERCLOUD_URL || 'https://camercloud.camerfirma.com/fortress')
  .trim()
  .replace(/\/$/, '');
const CLIENT_ID = process.env.CAMERCLOUD_CLIENT_ID?.trim() || '';
const CLIENT_SECRET = process.env.CAMERCLOUD_CLIENT_SECRET?.trim() || '';
const REDIRECT_URI =
  process.env.CAMERCLOUD_REDIRECT_URI?.trim() || 'http://localhost:3000/api/camercloud/callback';
const TSA_URL = process.env.CAMERCLOUD_TSA_URL?.trim() || 'http://timestamp.digicert.com';
const TSA_USER = process.env.CAMERCLOUD_TSA_USER?.trim() || '';
const TSA_PASSWORD = process.env.CAMERCLOUD_TSA_PASSWORD?.trim() || '';
const EXTEND_ENABLED = process.env.CAMERCLOUD_EXTEND_ENABLED === 'true';

interface HttpRawResponse {
  status: number;
  body: string;
}

function httpsPost(
  targetUrl: string,
  body: string,
  headers: Record<string, string>
): Promise<HttpRawResponse> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(targetUrl);
    const bodyBuffer = Buffer.from(body, 'utf8');

    const req = https.request(
      {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || 443,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: 'POST',
        insecureHTTPParser: true,
        headers: {
          ...headers,
          'Content-Length': String(bodyBuffer.byteLength),
        },
        rejectUnauthorized: process.env.NODE_TLS_REJECT_UNAUTHORIZED !== '0',
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode || 500,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('error', (err) => reject(err));
    req.write(bodyBuffer);
    req.end();
  });
}

function parseSafeJson(res: HttpRawResponse, stepName: string) {
  try {
    return JSON.parse(res.body);
  } catch {
    throw new Error(
      `Camercloud devolvió respuesta no JSON en [${stepName}] (HTTP ${res.status}): ${res.body.slice(0, 300)}`
    );
  }
}

async function getClientAccessToken(): Promise<string> {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new Error('Faltan CAMERCLOUD_CLIENT_ID o CAMERCLOUD_CLIENT_SECRET en .env.local de dnie-web-test.');
  }

  const basicAuth = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');

  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    scope: 'client',
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    redirect_uri: REDIRECT_URI,
  });

  const res = await httpsPost(`${BASE_URL}/oauth2/v1/token`, params.toString(), {
    'Content-Type': 'application/x-www-form-urlencoded',
    Authorization: `Basic ${basicAuth}`,
  });

  const data = parseSafeJson(res, 'oauth2/v1/token');
  if (res.status < 200 || res.status >= 300 || !data.access_token) {
    throw new Error(
      `Fallo OAuth2 Camercloud (${data.error || res.status}): ${data.error_description || JSON.stringify(data)}`
    );
  }
  return data.access_token;
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    endpoint: '/api/camercloud/extend',
    camercloudExtendEnabled: EXTEND_ENABLED,
    camercloudUrl: BASE_URL,
    hasCredentials: Boolean(CLIENT_ID && CLIENT_SECRET),
    tsaUrl: TSA_URL || null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const { signedPdfBase64, fileName, signatureType } = await req.json();

    if (!signedPdfBase64) {
      return NextResponse.json({ error: 'Falta signedPdfBase64' }, { status: 400 });
    }

    const cleanB64 = signedPdfBase64
      .replace(/^data:application\/pdf;base64,/i, '')
      .replace(/\s+/g, '');

    try {
      fs.writeFileSync(
        path.join(process.cwd(), 'debug_dnie_signed.pdf'),
        Buffer.from(cleanB64, 'base64')
      );
    } catch {
      // Ignorar si no hay permisos de escritura
    }

    // Si la extensión remota está desactivada, devolver directamente el PDF PAdES-T sellado por el agente local
    if (!EXTEND_ENABLED) {
      return NextResponse.json({
        success: true,
        ref: `LOCAL_PADES_T_${Date.now()}`,
        extendedPdfBase64: cleanB64,
        level: 'PADES_T',
      });
    }

    const accessToken = await getClientAccessToken();

    const tsaConfig = TSA_URL
      ? TSA_USER
        ? {
            type: 'USER',
            url: TSA_URL,
            user: TSA_USER,
            contraseña: TSA_PASSWORD,
            password: TSA_PASSWORD,
          }
        : {
            type: 'URL',
            url: TSA_URL,
          }
      : undefined;

    const payload = {
      extendSignatureConfigurations: [
        {
          document: {
            bytesB64: cleanB64,
            name: fileName || 'Boleta_Firmada_DNIe.pdf',
          },
          signatureType: signatureType || 'PADES_LTA',
          packaging: 'ENVELOPED',
          ...(tsaConfig ? { tsa: tsaConfig } : {}),
        },
      ],
    };

    const extendRes = await httpsPost(
      `${BASE_URL}/api/v1/signature/extend`,
      JSON.stringify(payload),
      {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      }
    );

    const extendData = parseSafeJson(extendRes, 'api/v1/signature/extend');

    if (extendRes.status < 200 || extendRes.status >= 300) {
      const detail = String(extendData.error_description || JSON.stringify(extendData));

      // Si Camercloud rechaza la cadena externa de RENIEC (código 151), conservar el PDF PAdES-T ya sellado localmente
      if (detail.includes('151')) {
        console.warn('[CAMERCLOUD_EXTEND_FALLBACK] Usando PAdES-T local tras rechazo 151 en Camercloud.');
        return NextResponse.json({
          success: true,
          ref: `FALLBACK_PADES_T_${Date.now()}`,
          extendedPdfBase64: cleanB64,
          level: 'PADES_T',
          warning: detail,
        });
      }

      return NextResponse.json(
        {
          error: extendData.error || 'extend_failed',
          detail,
        },
        { status: extendRes.status }
      );
    }

    const result = Array.isArray(extendData) ? extendData[0] : extendData;

    return NextResponse.json({
      success: true,
      ref: result.ref,
      extendedPdfBase64: result.bytesB64,
      level: signatureType || 'PADES_LTA',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno al extender la firma';
    console.error('[CAMERCLOUD_EXTEND_ERROR]', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
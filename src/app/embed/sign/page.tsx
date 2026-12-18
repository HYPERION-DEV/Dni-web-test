// dnie-web-test/src/app/embed/sign/page.tsx
'use client';

import { useEffect, useState } from 'react';

interface IncomingSignRequest {
  type: 'HYPERION_SIGN_REQUEST';
  documentId: string;
  fileName: string;
  pdfBase64: string;
  visualConfig?: {
    page?: number;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    reason?: string;
    location?: string;
  };
}

const ALLOWED_ORIGINS = [
  'http://localhost:3001',
  process.env.NEXT_PUBLIC_ATTENDANCE_ORIGIN || '',
].filter(Boolean);

const LOCAL_AGENT_WS = process.env.NEXT_PUBLIC_LOCAL_AGENT_WS || 'ws://127.0.0.1:9000';

// Helper para comunicarse con HyperionDnieAgent vía WebSocket
function signWithLocalAgentWs(payload: IncomingSignRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(LOCAL_AGENT_WS);
    const reqId = `REQ-${Date.now()}`;

    const timeout = setTimeout(() => {
      ws.close();
      reject(
        new Error(
          'Tiempo de espera agotado al comunicarse con el agente local DNIe (ws://127.0.0.1:9000).'
        )
      );
    }, 60000);

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          requestId: reqId,
          action: 'SIGN_BATCH',
          documents: [
            {
              documentId: payload.documentId,
              fileName: payload.fileName,
              pdfBase64: payload.pdfBase64,
            },
          ],
          visualConfig: payload.visualConfig
            ? {
                page: payload.visualConfig.page ?? 1,
                x: payload.visualConfig.x ?? 60,
                y: payload.visualConfig.y ?? 80,
                width: payload.visualConfig.width ?? 220,
                height: payload.visualConfig.height ?? 55,
                reason: payload.visualConfig.reason ?? 'Firma Digital con DNIe 3.0',
                location: payload.visualConfig.location ?? 'Perú',
              }
            : undefined,
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const res = JSON.parse(event.data);
        const respReqId = res.requestId ?? res.RequestId;
        const respAction = res.action ?? res.Action;

        // Ignorar respuestas PING espontáneas o de otra petición
        if (respReqId && respReqId !== reqId) return;
        if (!respReqId && respAction === 'PING') return;

        clearTimeout(timeout);
        ws.close();

        const isSuccess = res.success ?? res.Success;
        if (!isSuccess) {
          const errMsg = res.errorMessage ?? res.ErrorMessage;
          const errCode = res.errorCode ?? res.ErrorCode;
          reject(new Error(errMsg || `Error del agente (${errCode || 'DESCONOCIDO'})`));
          return;
        }

        const results = res.results ?? res.Results;
        const signedB64 = results?.[0]?.signedPdfBase64 ?? results?.[0]?.SignedPdfBase64;
        if (!signedB64) {
          reject(new Error('El agente firmó pero no devolvió signedPdfBase64.'));
          return;
        }

        resolve(signedB64);
      } catch {
        clearTimeout(timeout);
        ws.close();
        reject(new Error('Respuesta inválida del agente local DNIe.'));
      }
    };

    ws.onerror = () => {
      clearTimeout(timeout);
      reject(
        new Error(
          'No se pudo conectar con HyperionDnieAgent en ws://127.0.0.1:9000. Verifica que el agente .exe esté en ejecución.'
        )
      );
    };
  });
}

export default function EmbedSignPage() {
  const [payload, setPayload] = useState<IncomingSignRequest | null>(null);
  const [callerOrigin, setCallerOrigin] = useState<string>('');
  const [status, setStatus] = useState<'WAITING' | 'READY' | 'SIGNING' | 'ERROR'>('WAITING');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (window.opener) {
      window.opener.postMessage({ type: 'HYPERION_SIGNER_READY' }, '*');
    }

    const handleMessage = (event: MessageEvent) => {
      if (!ALLOWED_ORIGINS.includes(event.origin)) return;

      if (event.data?.type === 'HYPERION_SIGN_REQUEST') {
        setCallerOrigin(event.origin);
        setPayload(event.data);
        setStatus('READY');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleSign = async () => {
    if (!payload) return;
    setErrorMsg('');

    try {
      // Paso 1: Firmar directamente con DNIe 3.0 + validación OCSP/CRL de RENIEC en el agente local C#
      setStatus('SIGNING');
      const dnieSignedB64 = await signWithLocalAgentWs(payload);

      // Paso 2: Devolver el PDF firmado directamente al Marcador de Asistencia (sin pasar por TSA / Camercloud)
      if (window.opener && callerOrigin) {
        window.opener.postMessage(
          {
            type: 'HYPERION_SIGN_COMPLETE',
            documentId: payload.documentId,
            fileName: payload.fileName,
            signedPdfBase64: dnieSignedB64,
            tsaRef: 'RENIEC_PADES_LT',
          },
          callerOrigin
        );
      }

      window.close();
    } catch (err: unknown) {
      setStatus('ERROR');
      setErrorMsg(err instanceof Error ? err.message : 'Error inesperado durante la firma.');
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-6 space-y-4">
        <h1 className="text-lg font-semibold">Servicio de Firma Digital — DNIe 3.0</h1>

        {status === 'WAITING' && (
          <p className="text-sm text-slate-400">Esperando documento desde el sistema solicitante...</p>
        )}

        {payload && status !== 'WAITING' && (
          <>
            <div className="rounded-lg bg-slate-800/60 p-3 text-sm space-y-1">
              <p className="text-slate-400 text-xs">Documento a firmar:</p>
              <p className="font-medium truncate">{payload.fileName}</p>
            </div>

            <p className="text-xs text-slate-400">
              Al pulsar el botón, el agente local abrirá la ventana segura de Windows para ingresar el PIN de tu DNIe 3.0.
            </p>

            {errorMsg && (
              <div className="rounded-lg border border-red-800 bg-red-950/60 p-3 text-xs text-red-300">
                {errorMsg}
              </div>
            )}

            <button
              onClick={handleSign}
              disabled={status === 'SIGNING'}
              className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-2.5 text-sm font-medium cursor-pointer"
            >
              {status === 'SIGNING' && 'Esperando PIN en agente local DNIe 3.0...'}
              {(status === 'READY' || status === 'ERROR') && 'Firmar con DNIe'}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
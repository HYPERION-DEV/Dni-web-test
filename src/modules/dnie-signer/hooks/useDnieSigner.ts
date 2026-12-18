// src/modules/dnie-signer/hooks/useDnieSigner.ts
'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import type {
  SignerStatus,
  SignRequest,
  SignResponse,
  SignDocumentItem,
  SignVisualConfig,
  SignedDocumentResult,
} from '../types/signer.types';

const AGENT_WS_URL = 'ws://127.0.0.1:9000';
const REQUEST_TIMEOUT_MS = 120_000;

export function useDnieSigner() {
  const [status, setStatus] = useState<SignerStatus>({
    connectionState: 'DISCONNECTED',
    readerConnected: false,
    cardInserted: false,
    readerName: null,
    certificate: null,
    lastError: null,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const pendingMapRef = useRef<
    Map<
      string,
      {
        resolve: (res: SignResponse) => void;
        reject: (err: Error) => void;
        timer: ReturnType<typeof setTimeout>;
      }
    >
  >(new Map());

  const closeSocket = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignorar cierre previo
      }
      wsRef.current = null;
    }
  }, []);

  const ensureConnected = useCallback((): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        resolve(wsRef.current);
        return;
      }

      closeSocket();
      setStatus((prev) => ({
        ...prev,
        connectionState: 'CONNECTING',
        lastError: null,
      }));

      const ws = new WebSocket(AGENT_WS_URL);
      const connectTimer = setTimeout(() => {
        ws.close();
        const errMsg =
          'No se pudo conectar con el Agente Local Hyperion DNIe (ws://127.0.0.1:9000). Verifique que el programa esté abierto en Windows.';
        setStatus((prev) => ({
          ...prev,
          connectionState: 'ERROR',
          lastError: { code: 'AGENT_OFFLINE', message: errMsg },
        }));
        reject(new Error(errMsg));
      }, 4000);

      ws.onopen = () => {
        clearTimeout(connectTimer);
        wsRef.current = ws;
        setStatus((prev) => ({ ...prev, connectionState: 'READY', lastError: null }));
        resolve(ws);
      };

      ws.onmessage = (event) => {
        try {
          const parsed: SignResponse = JSON.parse(String(event.data));
          const entry = pendingMapRef.current.get(parsed.requestId);
          if (entry) {
            clearTimeout(entry.timer);
            pendingMapRef.current.delete(parsed.requestId);
            entry.resolve(parsed);
          }
        } catch {
          // Ignorar mensaje no JSON
        }
      };

      ws.onerror = () => {
        clearTimeout(connectTimer);
        const errMsg =
          'El Agente Local Hyperion DNIe no está ejecutándose en esta computadora.';
        setStatus((prev) => ({
          ...prev,
          connectionState: 'ERROR',
          lastError: { code: 'AGENT_OFFLINE', message: errMsg },
        }));
        reject(new Error(errMsg));
      };

      ws.onclose = () => {
        wsRef.current = null;
        pendingMapRef.current.forEach((entry, reqId) => {
          clearTimeout(entry.timer);
          entry.reject(new Error('Se cerró la conexión con el agente local de firma.'));
          pendingMapRef.current.delete(reqId);
        });
        setStatus((prev) =>
          prev.connectionState === 'ERROR'
            ? prev
            : { ...prev, connectionState: 'DISCONNECTED' }
        );
      };
    });
  }, [closeSocket]);

  const sendCommand = useCallback(
    async (payload: Omit<SignRequest, 'requestId'>): Promise<SignResponse> => {
      const ws = await ensureConnected();
      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      return new Promise<SignResponse>((resolve, reject) => {
        const timer = setTimeout(() => {
          pendingMapRef.current.delete(requestId);
          reject(new Error('Tiempo de espera agotado esperando respuesta del lector DNIe.'));
        }, REQUEST_TIMEOUT_MS);

        pendingMapRef.current.set(requestId, { resolve, reject, timer });
        ws.send(JSON.stringify({ ...payload, requestId }));
      });
    },
    [ensureConnected]
  );

  const checkHardwareStatus = useCallback(async (): Promise<SignResponse | null> => {
    try {
      const res = await sendCommand({ action: 'GET_STATUS' });
      if (!res.success) {
        setStatus((prev) => ({
          ...prev,
          connectionState: 'ERROR',
          readerConnected: false,
          cardInserted: false,
          certificate: null,
          lastError: {
            code: res.errorCode || 'MIDDLEWARE_NOT_FOUND',
            message: res.errorMessage || 'Error consultando el lector DNIe.',
          },
        }));
        return res;
      }

      setStatus({
        connectionState: 'READY',
        readerConnected: Boolean(res.readerConnected),
        cardInserted: Boolean(res.cardInserted),
        readerName: res.readerName || null,
        certificate: res.certificate || null,
        lastError: null,
      });
      return res;
    } catch {
      return null;
    }
  }, [sendCommand]);

  const signDocuments = useCallback(
    async (
      documents: SignDocumentItem[],
      visualConfig?: SignVisualConfig
    ): Promise<SignedDocumentResult[]> => {
      setStatus((prev) => ({
        ...prev,
        connectionState: 'AWAITING_PIN',
        lastError: null,
      }));

      try {
        const res = await sendCommand({
          action: 'SIGN_BATCH',
          documents,
          visualConfig,
        });

        if (!res.success || !res.results) {
          const code = res.errorCode || 'SIGNING_FAILED';
          const message = res.errorMessage || 'No se pudo completar la firma con DNIe.';
          setStatus((prev) => ({
            ...prev,
            connectionState: 'ERROR',
            lastError: { code, message },
          }));
          throw new Error(message);
        }

        setStatus((prev) => ({
          ...prev,
          connectionState: 'READY',
          certificate: res.certificate || prev.certificate,
          lastError: null,
        }));

        return res.results;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error inesperado al firmar.';
        setStatus((prev) => ({
          ...prev,
          connectionState: 'ERROR',
          lastError: prev.lastError || { code: 'SIGNING_FAILED', message: msg },
        }));
        throw err;
      }
    },
    [sendCommand]
  );

  useEffect(() => {
    return () => closeSocket();
  }, [closeSocket]);

  return {
    status,
    checkHardwareStatus,
    signDocuments,
  };
}
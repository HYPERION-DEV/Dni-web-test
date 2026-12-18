// src/modules/dnie-signer/components/DnieSignModal.tsx
'use client';

import React, { useEffect } from 'react';
import {
  ShieldCheck,
  Usb,
  CreditCard,
  AlertTriangle,
  RefreshCw,
  KeyRound,
  X,
  CheckCircle2,
} from 'lucide-react';
import { useDnieSigner } from '../hooks/useDnieSigner';
import type {
  SignDocumentItem,
  SignVisualConfig,
  SignedDocumentResult,
} from '../types/signer.types';

export interface DnieSignModalProps {
  isOpen: boolean;
  onClose: () => void;
  documents: SignDocumentItem[];
  visualConfig?: SignVisualConfig;
  onSigned: (results: SignedDocumentResult[]) => void | Promise<void>;
}

export function DnieSignModal({
  isOpen,
  onClose,
  documents,
  visualConfig,
  onSigned,
}: DnieSignModalProps) {
  const { status, checkHardwareStatus, signDocuments } = useDnieSigner();

  useEffect(() => {
    if (isOpen) {
      checkHardwareStatus();
    }
  }, [isOpen, checkHardwareStatus]);

  if (!isOpen) return null;

  const isBusy =
    status.connectionState === 'CONNECTING' ||
    status.connectionState === 'AWAITING_PIN' ||
    status.connectionState === 'SIGNING';

  const canSign =
    status.connectionState === 'READY' &&
    status.readerConnected &&
    status.cardInserted &&
    Boolean(status.certificate) &&
    documents.length > 0;

  const handleExecuteSign = async () => {
    try {
      const signedResults = await signDocuments(documents, visualConfig);
      await onSigned(signedResults);
      onClose();
    } catch {
      // El error se muestra dentro del modal
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-950 p-6 text-white shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-[#00BFA5]" />
            <div>
              <h3 className="text-base font-bold">
                Firma Digital con DNIe (Hyperion Intellireader)
              </h3>
              <p className="text-xs text-slate-400">
                Estándar PAdES-B — Ley N° 27269 / SUNAFIL
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-300">Estado del Hardware Local</span>
            <button
              type="button"
              onClick={() => checkHardwareStatus()}
              disabled={isBusy}
              className="inline-flex items-center gap-1 text-[#00BFA5] hover:underline disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              Detectar nuevamente
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-slate-800 pt-2">
            <span className="flex items-center gap-2 text-slate-400">
              <Usb className="h-4 w-4 text-slate-300" />
              Lector SmartCard:
            </span>
            <span className={status.readerConnected ? 'font-bold text-emerald-400' : 'text-rose-400'}>
              {status.readerConnected
                ? status.readerName || 'Hyperion Intellireader Conectado'
                : 'No detectado'}
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-slate-800 pt-2">
            <span className="flex items-center gap-2 text-slate-400">
              <CreditCard className="h-4 w-4 text-slate-300" />
              Tarjeta DNIe:
            </span>
            <span className={status.cardInserted ? 'font-bold text-emerald-400' : 'text-amber-400'}>
              {status.cardInserted ? 'Insertada y lista' : 'Inserte su DNIe en el lector'}
            </span>
          </div>

          {status.certificate && (
            <div className="mt-2 rounded-lg border border-emerald-800/50 bg-emerald-950/30 p-3 space-y-1">
              <p className="flex items-center gap-1.5 font-bold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                {status.certificate.subjectName}
              </p>
              <p className="text-[11px] text-slate-300">
                DNI: <strong>{status.certificate.dni}</strong> · Emisor: {status.certificate.issuer}
              </p>
              <p className="text-[11px] text-slate-400">
                Válido hasta: {status.certificate.validUntil}
              </p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-3.5 text-xs">
          <p className="text-slate-300">
            Documentos preparados para firmar:{' '}
            <strong className="text-white">{documents.length} boleta(s) PDF</strong>
          </p>
          {status.connectionState === 'AWAITING_PIN' && (
            <p className="mt-2 flex items-center gap-2 font-semibold text-amber-300">
              <KeyRound className="h-4 w-4 animate-pulse" />
              Ingrese su PIN en la ventana emergente de Windows para autorizar la firma...
            </p>
          )}
        </div>

        {status.lastError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-800/60 bg-rose-950/40 p-3.5 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <div>
              <p className="font-bold text-rose-300">
                Error ({status.lastError.code})
              </p>
              <p className="mt-0.5">{status.lastError.message}</p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleExecuteSign}
            disabled={!canSign || isBusy}
            className="inline-flex items-center gap-2 rounded-lg bg-[#005F87] px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#005F87]/80 disabled:opacity-40 cursor-pointer"
          >
            <KeyRound className="h-4 w-4 text-[#00BFA5]" />
            {isBusy ? 'Procesando firma...' : `Firmar con DNIe (${documents.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
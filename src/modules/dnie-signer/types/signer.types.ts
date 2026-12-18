// src/modules/dnie-signer/types/signer.types.ts

export type AgentConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'READY'
  | 'AWAITING_PIN'
  | 'SIGNING'
  | 'ERROR';

export type DnieErrorCode =
  | 'AGENT_OFFLINE'
  | 'MIDDLEWARE_NOT_FOUND'
  | 'READER_NOT_FOUND'
  | 'CARD_NOT_INSERTED'
  | 'CERTIFICATE_NOT_FOUND'
  | 'PIN_CANCELLED'
  | 'PIN_INCORRECT'
  | 'PIN_LOCKED'
  | 'PDF_INVALID'
  | 'SIGNING_FAILED';

export interface DnieCertificateInfo {
  subjectName: string;
  dni: string;
  serialNumber: string;
  issuer: string;
  validUntil: string;
  readerName: string;
}

export interface SignDocumentItem {
  /** Identificador único en tu sistema (ej. ID de la boleta o período) */
  documentId: string;
  /** Nombre del archivo (ej. "Boleta_2026-12_75901183.pdf") */
  fileName: string;
  /** PDF original en Base64 (con o sin prefijo data:application/pdf;base64,) */
  pdfBase64: string;
}

export interface SignVisualConfig {
  /** Página donde estampar el sello visual (1-indexed, por defecto 1) */
  page?: number;
  /** Coordenada X desde la izquierda en puntos PDF (por defecto 35) */
  x?: number;
  /** Coordenada Y desde abajo en puntos PDF (por defecto 55) */
  y?: number;
  /** Ancho del sello visual en puntos (por defecto 185) */
  width?: number;
  /** Alto del sello visual en puntos (por defecto 48) */
  height?: number;
  /** Motivo legal que queda incrustado en el diccionario /Reason del PDF */
  reason?: string;
  /** Ubicación que queda incrustada en /Location del PDF */
  location?: string;
}

export interface SignRequest {
  requestId: string;
  action: 'PING' | 'GET_STATUS' | 'SIGN_BATCH';
  documents?: SignDocumentItem[];
  visualConfig?: SignVisualConfig;
}

export interface SignedDocumentResult {
  documentId: string;
  fileName: string;
  signedPdfBase64: string;
  signedAtIso: string;
  signerDni: string;
  signerName: string;
}

export interface SignResponse {
  requestId: string;
  success: boolean;
  action: 'PING' | 'GET_STATUS' | 'SIGN_BATCH';
  errorCode?: DnieErrorCode;
  errorMessage?: string;
  readerConnected?: boolean;
  cardInserted?: boolean;
  readerName?: string;
  certificate?: DnieCertificateInfo;
  results?: SignedDocumentResult[];
}

export interface SignerStatus {
  connectionState: AgentConnectionState;
  readerConnected: boolean;
  cardInserted: boolean;
  readerName: string | null;
  certificate: DnieCertificateInfo | null;
  lastError: {
    code: DnieErrorCode;
    message: string;
  } | null;
}
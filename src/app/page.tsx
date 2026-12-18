// src/app/page.tsx
'use client';

import { useState } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { FileText, Download, CheckCircle2 } from 'lucide-react';
import { DnieSignButton } from '@/modules/dnie-signer';

export default function DnieTestSandboxPage() {
  const [signedPdfBase64, setSignedPdfBase64] = useState<string | null>(null);
  const [signerInfo, setSignerInfo] = useState<string | null>(null);

  const generarBoletaPruebaBase64 = async (): Promise<string> => {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    page.drawText('BOLETA DE PAGO DE PRUEBA — HYPERION', {
      x: 50,
      y: 770,
      size: 16,
      font: fontBold,
      color: rgb(0, 0.37, 0.53),
    });

    page.drawText('Trabajador: Colaborador de Prueba | Periodo: 2026-12', {
      x: 50,
      y: 740,
      size: 11,
      font,
    });

    page.drawText('Neto a Pagar: S/ 2,500.00', {
      x: 50,
      y: 715,
      size: 12,
      font: fontBold,
    });

    page.drawRectangle({
      x: 50,
      y: 60,
      width: 200,
      height: 55,
      borderWidth: 1,
      borderColor: rgb(0.6, 0.6, 0.6),
    });

    const bytes = await pdfDoc.save();
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  const descargarPdfFirmado = () => {
    if (!signedPdfBase64) return;
    const link = document.createElement('a');
    link.href = `data:application/pdf;base64,${signedPdfBase64}`;
    link.download = `Boleta_Firmada_DNIe_${Date.now()}.pdf`;
    link.click();
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <div className="max-w-xl w-full rounded-2xl border border-slate-800 bg-slate-900/70 p-8 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
          <FileText className="w-7 h-7 text-[#00BFA5]" />
          <div>
            <h1 className="text-lg font-bold">Laboratorio de Firma Digital DNIe</h1>
            <p className="text-xs text-slate-400">
              Prueba aislada con Lector Hyperion Intellireader + Agente Local C#
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Al pulsar el botón inferior, se generará un PDF en memoria, se conectará por{' '}
          <code className="text-[#00BFA5]">ws://127.0.0.1:9000</code> al agente local de Windows,
          solicitará el PIN de tu DNIe y devolverá el documento firmado criptográficamente.
        </p>

        <div className="pt-2">
          <DnieSignButton
            label="Generar y Firmar PDF de Prueba con DNIe"
            visualConfig={{
              page: 1,
              x: 55,
              y: 65,
              width: 190,
              height: 45,
              reason: 'Prueba de Firma Digital PAdES-B con DNIe',
              location: 'Ica, Perú',
            }}
            onPrepareDocuments={async () => {
              const pdfBase64 = await generarBoletaPruebaBase64();
              return [
                {
                  documentId: 'TEST-001',
                  fileName: 'Boleta_Prueba.pdf',
                  pdfBase64,
                },
              ];
            }}
            onSigned={(results) => {
              const first = results[0];
              if (first) {
                setSignedPdfBase64(first.signedPdfBase64);
                setSignerInfo(`${first.signerName} (DNI: ${first.signerDni})`);
              }
            }}
          />
        </div>

        {signedPdfBase64 && (
          <div className="rounded-xl border border-emerald-700/50 bg-emerald-950/30 p-4 space-y-3">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4" />
              ¡Documento firmado exitosamente!
            </div>
            <p className="text-xs text-slate-300">
              Firmante verificado: <strong>{signerInfo}</strong>
            </p>
            <button
              type="button"
              onClick={descargarPdfFirmado}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Descargar PDF Firmado y Verificar en Adobe Acrobat
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
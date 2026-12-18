// src/modules/dnie-signer/components/DnieSignButton.tsx
'use client';

import React, { useState } from 'react';
import { CreditCard } from 'lucide-react';
import { DnieSignModal } from './DnieSignModal';
import type {
  SignDocumentItem,
  SignVisualConfig,
  SignedDocumentResult,
} from '../types/signer.types';

export interface DnieSignButtonProps {
  documents?: SignDocumentItem[];
  onPrepareDocuments?: () => Promise<SignDocumentItem[]>;
  visualConfig?: SignVisualConfig;
  onSigned: (results: SignedDocumentResult[]) => void | Promise<void>;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export function DnieSignButton({
  documents = [],
  onPrepareDocuments,
  visualConfig,
  onSigned,
  label = 'Firmar con DNIe',
  disabled = false,
  className,
}: DnieSignButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [preparedDocs, setPreparedDocs] = useState<SignDocumentItem[]>(documents);
  const [preparing, setPreparing] = useState(false);

  const handleOpen = async () => {
    if (onPrepareDocuments) {
      setPreparing(true);
      try {
        const docs = await onPrepareDocuments();
        setPreparedDocs(docs);
        setIsModalOpen(true);
      } finally {
        setPreparing(false);
      }
    } else {
      setPreparedDocs(documents);
      setIsModalOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={disabled || preparing}
        className={
          className ||
          'inline-flex items-center gap-2 rounded-lg bg-[#005F87] hover:bg-[#005F87]/80 border border-[#00BFA5]/40 px-4 py-2 text-xs font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-50'
        }
      >
        <CreditCard className="h-4 w-4 text-[#00BFA5]" />
        {preparing ? 'Preparando PDF...' : label}
      </button>

      <DnieSignModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        documents={preparedDocs}
        visualConfig={visualConfig}
        onSigned={onSigned}
      />
    </>
  );
}
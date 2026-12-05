'use client';

import { FileDown, FileText, Truck } from 'lucide-react';
import { useState } from 'react';
import { Panel, Status } from '@/ui/primitives';

export function PdfDocumentsPanel({
  mode,
  resourceId,
  versionId,
  codigoReferencia,
  empresaNombre,
  highlighted = false,
  canDownloadComprobante = true,
  canGenerateRemision = true,
}: {
  mode: 'cotizacion' | 'orden';
  resourceId: string;
  versionId?: string;
  codigoReferencia: string;
  empresaNombre: string;
  highlighted?: boolean;
  canDownloadComprobante?: boolean;
  canGenerateRemision?: boolean;
}) {
  const [showRemisionForm, setShowRemisionForm] = useState(false);
  const [destino, setDestino] = useState(`SEDE ${empresaNombre.toUpperCase()} - LIMA / CALLAO`);
  const [pesoKg, setPesoKg] = useState('7');
  const [conductor, setConductor] = useState('JAVIER WALTER ORTEGA SOTO');
  const [licencia, setLicencia] = useState('Q42428889');
  const [placa, setPlaca] = useState('BPS703');
  const [ocRef, setOcRef] = useState(codigoReferencia);
  const [formaPago, setFormaPago] = useState('DEPÓSITO EN CUENTA');
  const [condicionPago, setCondicionPago] = useState('Factura 30 días');

  const comprobanteParams = new URLSearchParams({
    tipo: 'boleta',
    formaPago,
    condicionPago,
  });
  if (versionId) comprobanteParams.set('versionId', versionId);

  const cotizacionPdfUrl = `/api/v1/cotizaciones/${encodeURIComponent(resourceId)}/documentos/comprobante?${comprobanteParams.toString()}`;
  const cotizacionStandardUrl = `/api/v1/cotizaciones/${encodeURIComponent(resourceId)}/documentos/comprobante?${
    versionId ? `versionId=${encodeURIComponent(versionId)}` : ''
  }`;

  const remisionParams = new URLSearchParams({
    destino,
    pesoKg,
    conductor,
    licencia,
    placa,
    oc: ocRef,
  });
  const remisionPdfUrl =
    mode === 'cotizacion'
      ? `/api/v1/cotizaciones/${encodeURIComponent(resourceId)}/documentos/remision?${remisionParams.toString()}`
      : `/api/v1/ordenes/${encodeURIComponent(resourceId)}/documentos/remision?${remisionParams.toString()}`;

  return (
    <Panel
      title={mode === 'cotizacion' ? 'Documentos PDF HANEX' : 'Guía de Remisión (PDF)'}
      icon={FileText}
      tools={
        <Status tone={highlighted ? 'good' : 'neutral'}>
          {highlighted ? 'Listo para emitir' : 'Pre-emisión PDF'}
        </Status>
      }
    >
      <div className="panel-body stack">
        <p className="small muted">
          {mode === 'cotizacion'
            ? 'Genera automáticamente los documentos comerciales en PDF con los datos de la cotización y formatos HANEX S.A.C.'
            : 'Emite la Guía de Remisión Electrónica Remitente en PDF prellenada con la orden, componente y cantidad recibida.'}
        </p>

        <div className="actions">
          {mode === 'cotizacion' && canDownloadComprobante && (
            <>
              <a
                className="button button--primary"
                href={cotizacionPdfUrl}
                target="_blank"
                rel="noreferrer"
              >
                <FileDown size={16} aria-hidden="true" />
                Boleta / Comprobante PDF
              </a>
              <a
                className="button button--secondary"
                href={cotizacionStandardUrl}
                target="_blank"
                rel="noreferrer"
              >
                <FileText size={16} aria-hidden="true" />
                Cotización PDF
              </a>
            </>
          )}
          {canGenerateRemision && (
            <button
              type="button"
              className="button button--dark"
              onClick={() => setShowRemisionForm((prev) => !prev)}
            >
              <Truck size={16} aria-hidden="true" />
              {showRemisionForm ? 'Ocultar datos de remisión' : 'Guía de Remisión PDF'}
            </button>
          )}
        </div>

        {canGenerateRemision && showRemisionForm && (
          <div className="stack">
            <div className="form-grid">
              {mode === 'cotizacion' && (
                <>
                  <div className="field">
                    <label htmlFor={`pdf-pago-${resourceId}`}>Forma de pago</label>
                    <input
                      id={`pdf-pago-${resourceId}`}
                      value={formaPago}
                      onChange={(e) => setFormaPago(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`pdf-cond-${resourceId}`}>Condición de pago</label>
                    <input
                      id={`pdf-cond-${resourceId}`}
                      value={condicionPago}
                      onChange={(e) => setCondicionPago(e.target.value)}
                    />
                  </div>
                </>
              )}
              <div className="field field--wide">
                <label htmlFor={`pdf-dest-${resourceId}`}>Punto de destino</label>
                <input
                  id={`pdf-dest-${resourceId}`}
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor={`pdf-peso-${resourceId}`}>Peso (KGM)</label>
                <input
                  id={`pdf-peso-${resourceId}`}
                  value={pesoKg}
                  onChange={(e) => setPesoKg(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor={`pdf-oc-${resourceId}`}>OC / Referencia</label>
                <input
                  id={`pdf-oc-${resourceId}`}
                  value={ocRef}
                  onChange={(e) => setOcRef(e.target.value)}
                />
              </div>
              <div className="field field--wide">
                <label htmlFor={`pdf-cond-nom-${resourceId}`}>Conductor</label>
                <input
                  id={`pdf-cond-nom-${resourceId}`}
                  value={conductor}
                  onChange={(e) => setConductor(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor={`pdf-lic-${resourceId}`}>Licencia</label>
                <input
                  id={`pdf-lic-${resourceId}`}
                  value={licencia}
                  onChange={(e) => setLicencia(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor={`pdf-placa-${resourceId}`}>Placa</label>
                <input
                  id={`pdf-placa-${resourceId}`}
                  value={placa}
                  onChange={(e) => setPlaca(e.target.value)}
                />
              </div>
            </div>
            <div className="actions">
              <a
                className="button button--primary"
                href={remisionPdfUrl}
                target="_blank"
                rel="noreferrer"
              >
                <FileDown size={16} aria-hidden="true" />
                Descargar Guía de Remisión PDF
              </a>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

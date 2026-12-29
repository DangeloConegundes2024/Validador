import { useState } from 'react';
import { Check, CheckCircle2, Copy, Eye, EyeOff, Lock, Maximize2, XCircle } from 'lucide-react';
import { EVIDENCE_REQUIREMENTS, ServiceOrder, UserRole } from '../types/domain';
import { formatDateTime, formatPhone, maskPhone } from '../utils/formatters';
import { EvidenceImage } from './EvidenceImage';
import { EvidenceLightbox } from './EvidenceLightbox';
import { StatusIndicator } from './StatusIndicator';

interface ServiceOrderCardProps {
  order: ServiceOrder;
  viewerRole: UserRole;
  canValidate: boolean;
  blockReason?: string | null;
  submissionLabel?: string;
  isHistoricalAttempt?: boolean;
  onValidate: (
    orderId: string,
    status: 'approved' | 'rejected',
    rejectionReason?: string,
  ) => Promise<void>;
}

export function ServiceOrderCard({
  order,
  viewerRole,
  canValidate,
  blockReason = null,
  submissionLabel,
  isHistoricalAttempt = false,
  onValidate,
}: ServiceOrderCardProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [showFullPhone, setShowFullPhone] = useState(false);

  const handleApprove = async () => {
    setValidationError(null);
    setSubmitting(true);
    try {
      await onValidate(order.id, 'approved');
      setRejecting(false);
      setRejectionReason('');
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Erro ao aprovar ATV.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReject = async () => {
    const trimmed = rejectionReason.trim();
    if (trimmed.length < 5) {
      setValidationError('Descreva o motivo da reprovação (mínimo 5 caracteres).');
      return;
    }
    setValidationError(null);
    setSubmitting(true);
    try {
      await onValidate(order.id, 'rejected', trimmed);
      setRejecting(false);
      setRejectionReason('');
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Erro ao reprovar ATV.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(order.contact_phone);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <article
      className={`overflow-hidden rounded-xl border bg-white ${
        isHistoricalAttempt
          ? 'border-slate-200 opacity-95'
          : 'border-slate-300/90 shadow-xs'
      }`}
    >
      {/* Card Header */}
      <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-6 sm:py-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 className="font-mono text-lg font-semibold tracking-tight text-[#0F172A] tabular-nums sm:text-xl">
            SA {order.sa_number}
          </h2>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <StatusIndicator status={order.validation_status} />
          {submissionLabel && (
            <>
              <span aria-hidden="true" className="hidden text-slate-300 sm:inline">
                ·
              </span>
              <span className="w-full text-xs font-medium text-slate-600 sm:w-auto">
                {submissionLabel}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span className="font-mono tabular-nums">{formatDateTime(order.created_at)}</span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 break-words">
            Técnico:{' '}
            <strong className="font-medium text-slate-700">
              {order.technician_name_snapshot}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 break-words">
            Supervisor:{' '}
            <strong className="font-medium text-slate-700">
              {order.supervisor_name_snapshot}
            </strong>
          </span>
        </div>
      </div>

      <div className="space-y-5 p-4 sm:space-y-6 sm:p-6">
        {/* Rejection Reason Notice */}
        {order.validation_status === 'rejected' && order.rejection_reason && (
          <div className="rounded-lg border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-900">
            <p className="font-semibold">
              Motivo da reprovação
              {order.validated_by_name ? ` (${order.validated_by_name})` : ''}
            </p>
            <p className="mt-1 break-words leading-relaxed text-red-800">
              {order.rejection_reason}
            </p>
            {order.validated_at && (
              <p className="mt-1.5 font-mono text-xs text-[#C62828] tabular-nums">
                Registrado em {formatDateTime(order.validated_at)}
              </p>
            )}
          </div>
        )}

        {/* Approval Meta Notice */}
        {order.validation_status === 'approved' && order.validated_by_name && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-xs text-emerald-900">
            Aprovado por <strong className="font-semibold">{order.validated_by_name}</strong>
            {order.validated_at && (
              <span className="font-mono tabular-nums">
                {' '}
                em {formatDateTime(order.validated_at)}
              </span>
            )}
            .
          </div>
        )}

        {/* Structured Attendance Data */}
        <section aria-label="Dados do atendimento">
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0 space-y-0.5">
              <dt className="text-xs font-medium text-slate-500">Acesso GPON</dt>
              <dd className="break-all font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                {order.gpon_access}
              </dd>
            </div>

            <div className="min-w-0 space-y-0.5">
              <dt className="text-xs font-medium text-slate-500">Atendeu o técnico</dt>
              <dd className="break-words text-sm font-semibold text-[#0F172A]">
                {order.contact_name}
              </dd>
              <dd className="flex items-center gap-1 font-mono text-xs text-slate-600 tabular-nums">
                <span>
                  {showFullPhone
                    ? formatPhone(order.contact_phone)
                    : maskPhone(order.contact_phone)}
                </span>
                <button
                  type="button"
                  onClick={() => setShowFullPhone((prev) => !prev)}
                  aria-label={showFullPhone ? 'Ocultar telefone de contato' : 'Mostrar telefone completo'}
                  title={showFullPhone ? 'Ocultar telefone' : 'Mostrar telefone'}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                >
                  {showFullPhone ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  aria-label="Copiar telefone de contato"
                  title="Copiar telefone"
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                >
                  {copiedPhone ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </dd>
            </div>

            <div className="min-w-0 space-y-0.5">
              <dt className="text-xs font-medium text-slate-500">E-mail informado</dt>
              <dd className="break-all text-sm font-medium text-slate-800">
                {order.reporter_email}
              </dd>
            </div>

            <div className="min-w-0 space-y-0.5">
              <dt className="text-xs font-medium text-slate-500">Fidelizou cliente</dt>
              <dd
                className={`text-sm font-bold ${
                  order.customer_retained === 'SIM' ? 'text-emerald-700' : 'text-slate-700'
                }`}
              >
                {order.customer_retained}
              </dd>
            </div>

            <div className="min-w-0 space-y-0.5 border-t border-slate-100 pt-3 sm:col-span-2 lg:col-span-4">
              <dt className="text-xs font-medium text-slate-500">
                Máscara de encerramento utilizada (snapshot preservado)
              </dt>
              <dd className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-[#0F172A]">
                <span className="font-mono font-semibold text-[#2563EB] tabular-nums">
                  {order.mask_code_snapshot}
                </span>
                <span className="break-words text-slate-700">
                  {order.mask_label_snapshot}
                </span>
              </dd>
            </div>
          </dl>
        </section>

        {/* Technical Narrative */}
        <section
          aria-label="Relato técnico"
          className="grid grid-cols-1 gap-5 border-t border-slate-200 pt-5 md:grid-cols-2 md:gap-6"
        >
          <div className="min-w-0 space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-500">Problema reclamado</h3>
            <p className="break-words text-sm leading-relaxed text-slate-800">
              {order.reported_issue}
            </p>
          </div>

          <div className="min-w-0 space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-500">
              Solução dada ao problema
            </h3>
            <p className="break-words text-sm leading-relaxed text-slate-800">
              {order.solution_description}
            </p>
          </div>
        </section>

        {/* Evidence Image Slots */}
        <section
          aria-label="Galeria de evidências"
          className="space-y-3 border-t border-slate-200 pt-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Evidências fotográficas ({order.evidences.length}/{Math.max(order.evidences.length, EVIDENCE_REQUIREMENTS.length)})
            </h3>
            <p className="text-xs text-slate-500">
              Toque em qualquer imagem para ampliar em tela cheia
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {order.evidences.map((evidence, idx) => (
              <figure key={evidence.id} className="group flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="relative block aspect-[4/3] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-left"
                >
                  <EvidenceImage
                    src={evidence.storage_path}
                    alt={evidence.title}
                    fallbackLabel={`Evidência ${evidence.slot}`}
                    className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                  />
                  <span className="pointer-events-none absolute inset-0 flex items-end justify-end bg-gradient-to-t from-[#0F172A]/60 via-transparent to-transparent p-2.5 opacity-90 transition-opacity group-hover:opacity-100">
                    <span className="inline-flex items-center gap-1 rounded bg-[#0F172A]/80 px-2 py-1 text-xs font-medium text-white backdrop-blur-xs">
                      <Maximize2 className="h-3 w-3" />
                      Ampliar
                    </span>
                  </span>
                </button>

                <figcaption className="space-y-0.5 px-0.5">
                  <p className="text-xs font-semibold text-slate-800">{evidence.title}</p>
                  <p className="text-[11px] leading-snug text-slate-500">
                    {evidence.description}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Validation Action Bar */}
        {order.validation_status !== 'pending' ? (
          <section className="border-t border-slate-200 pt-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="inline-flex items-start gap-2 text-xs text-slate-600">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>
                  {order.validation_status === 'approved'
                    ? `Aprovada${order.validated_by_name ? ` por ${order.validated_by_name}` : ''}${order.validated_at ? ` em ${formatDateTime(order.validated_at)}` : ''}. Informação salva apenas para consulta.`
                    : `Reprovada${order.validated_by_name ? ` por ${order.validated_by_name}` : ''}${order.validated_at ? ` em ${formatDateTime(order.validated_at)}` : ''}. Informação salva apenas para consulta.`}
                </span>
              </p>
              <div className="flex w-full flex-col-reverse gap-2.5 sm:w-auto sm:flex-row sm:items-center">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className={`inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap sm:h-10 sm:w-auto ${
                    order.validation_status === 'rejected'
                      ? 'border-red-200 bg-red-50/70 text-[#C62828]/75'
                      : 'border-slate-200 bg-slate-100 text-slate-400'
                  }`}
                >
                  <XCircle className="h-4 w-4" />
                  {order.validation_status === 'rejected' ? 'Reprovada' : 'Reprovar'}
                </button>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className={`inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border px-5 text-sm font-semibold whitespace-nowrap sm:h-10 sm:w-auto ${
                    order.validation_status === 'approved'
                      ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800/75'
                      : 'border-slate-200 bg-slate-100 text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {order.validation_status === 'approved' ? 'Aprovada' : 'Aprovar ATV'}
                </button>
              </div>
            </div>
          </section>
        ) : canValidate ? (
          <section className="space-y-3 border-t border-slate-200 pt-5">
            {!rejecting ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-500">
                  Revise as evidências e a máscara utilizada antes de concluir a validação. Após validar ou reprovar, o registro ficará bloqueado apenas para consulta.
                </p>
                <div className="flex w-full flex-col-reverse gap-2.5 sm:w-auto sm:flex-row sm:items-center">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setRejecting(true);
                      setValidationError(null);
                    }}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-[#C62828] transition-colors hover:bg-red-50 disabled:opacity-50 whitespace-nowrap sm:h-10 sm:w-auto"
                  >
                    <XCircle className="h-4 w-4" />
                    Reprovar
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleApprove}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap sm:h-10 sm:w-auto"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Aprovar ATV
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border border-red-200 bg-red-50/40 p-4">
                <label
                  htmlFor={`reject-reason-${order.id}`}
                  className="block text-sm font-semibold text-[#0F172A]"
                >
                  Motivo obrigatório da reprovação
                </label>
                <textarea
                  id={`reject-reason-${order.id}`}
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Ex.: Foto da etiqueta do modem sem nitidez no número de serial. Favor reenviar com foco e geolocalização."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-[#0F172A] placeholder:text-slate-400 focus:border-red-600 sm:text-sm"
                />
                {validationError && (
                  <p role="alert" className="text-xs font-medium text-[#C62828]">
                    {validationError}
                  </p>
                )}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setRejecting(false);
                      setValidationError(null);
                    }}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:h-9 sm:w-auto"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmReject}
                    className="h-10 w-full rounded-lg bg-[#C62828] px-4 text-xs font-semibold text-white hover:bg-[#E53935] disabled:opacity-50 sm:h-9 sm:w-auto"
                  >
                    Confirmar reprovação
                  </button>
                </div>
              </div>
            )}

            {!rejecting && validationError && (
              <p role="alert" className="text-xs font-medium text-[#C62828]">
                {validationError}
              </p>
            )}
          </section>
        ) : (
          viewerRole !== 'technician' && (
            <section className="border-t border-slate-200 pt-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="inline-flex items-start gap-2 text-xs text-slate-500">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>
                    {blockReason ||
                      'Modo somente leitura: seu perfil não possui permissão na hierarquia para validar esta ATV.'}
                  </span>
                </p>
                <div className="flex w-full flex-col-reverse gap-2.5 sm:w-auto sm:flex-row sm:items-center">
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-4 text-sm font-semibold text-slate-400 whitespace-nowrap sm:h-10 sm:w-auto"
                  >
                    <XCircle className="h-4 w-4" />
                    Reprovar
                  </button>
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-5 text-sm font-semibold text-slate-400 whitespace-nowrap sm:h-10 sm:w-auto"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Aprovar ATV
                  </button>
                </div>
              </div>
            </section>
          )
        )}
      </div>

      {lightboxIndex !== null && (
        <EvidenceLightbox
          saNumber={order.sa_number}
          evidences={order.evidences}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </article>
  );
}

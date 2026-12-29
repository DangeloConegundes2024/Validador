import { ChangeEvent, FormEvent, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Lock,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ClosingMask,
  CreateServiceOrderInput,
  CustomerRetained,
  EVIDENCE_REQUIREMENTS,
  EvidenceSlot,
  ServiceOrder,
  UserProfile,
} from '../types/domain';
import { demoSampleAssets } from '../services/repositories';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_UPLOAD_BYTES,
  fileToCompressedDataUrl,
  formatPhone,
  isValidEmail,
  isValidGponAccess,
  isValidSaNumber,
  onlyDigits,
  sanitizeEvidenceFileName,
  sanitizeGponAccess,
} from '../utils/formatters';
import { EvidenceImage } from './EvidenceImage';

interface TechnicianFormViewProps {
  currentUser: UserProfile;
  activeMasks: ClosingMask[];
  isSupabaseMode?: boolean;
  onSubmitOrder: (input: CreateServiceOrderInput) => Promise<ServiceOrder>;
  onOpenSaCard: (saNumber: string) => void;
}

interface EvidenceDraft {
  storage_path: string;
  file_name: string;
}

export function TechnicianFormView({
  currentUser,
  activeMasks,
  isSupabaseMode = false,
  onSubmitOrder,
  onOpenSaCard,
}: TechnicianFormViewProps) {
  const reporterName = currentUser.full_name;
  const reporterEmail = currentUser.email.trim().toLowerCase();
  const [saNumber, setSaNumber] = useState('');
  const [gponAccess, setGponAccess] = useState('');
  const [contactFirstName, setContactFirstName] = useState('');
  const [contactLastName, setContactLastName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [reportedIssue, setReportedIssue] = useState('');
  const [solutionDescription, setSolutionDescription] = useState('');
  const [closingMaskId, setClosingMaskId] = useState('');
  const [customerRetained, setCustomerRetained] = useState<CustomerRetained | ''>('');
  const [evidences, setEvidences] = useState<Record<EvidenceSlot, EvidenceDraft | null>>({
    1: null,
    2: null,
    3: null,
    4: null,
    5: null,
  });

  const [uploadingSlot, setUploadingSlot] = useState<EvidenceSlot | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<ServiceOrder | null>(null);

  const saDigits = onlyDigits(saNumber);
  const phoneDigits = onlyDigits(contactPhone);

  const handleFileSelected = async (
    slot: EvidenceSlot,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      setFormError(`A Evidência ${slot} deve ser uma imagem JPG, PNG ou WebP.`);
      return;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      setFormError(`A Evidência ${slot} excede o limite máximo de 10 MB.`);
      return;
    }

    setFormError(null);
    setUploadingSlot(slot);
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      setEvidences((prev) => ({
        ...prev,
        [slot]: {
          storage_path: dataUrl,
          file_name: sanitizeEvidenceFileName(file.name, `evidencia_${slot}.jpg`),
        },
      }));
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : `Não foi possível processar a Evidência ${slot}.`,
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleFillSamplePhotos = () => {
    setFormError(null);
    setEvidences((prev) => ({
      1: prev[1] ?? {
        storage_path: demoSampleAssets.modemLabelA,
        file_name: 'exemplo_etiqueta_modem.jpg',
      },
      2: prev[2] ?? {
        storage_path: demoSampleAssets.speedTest,
        file_name: 'exemplo_teste_velocidade.jpg',
      },
      3: prev[3] ?? {
        storage_path: demoSampleAssets.modemInstalledA,
        file_name: 'exemplo_modem_instalado.jpg',
      },
      4: prev[4] ?? {
        storage_path: demoSampleAssets.modemLabelB,
        file_name: 'exemplo_potencia_caixa.jpg',
      },
      5: prev[5] ?? {
        storage_path: demoSampleAssets.modemInstalledB,
        file_name: 'exemplo_potencia_cliente.jpg',
      },
    }));
  };

  const handleResetForm = () => {
    setSaNumber('');
    setGponAccess('');
    setContactFirstName('');
    setContactLastName('');
    setContactPhone('');
    setReportedIssue('');
    setSolutionDescription('');
    setClosingMaskId('');
    setCustomerRetained('');
    setEvidences({ 1: null, 2: null, 3: null, 4: null, 5: null });
    setFormError(null);
    setCreatedOrder(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!isValidEmail(reporterEmail)) {
      setFormError('1. O e-mail da sua conta autenticada é inválido. Contate o administrador.');
      return;
    }
    if (!isValidSaNumber(saDigits)) {
      setFormError('2. A SA da Atividade deve conter exatamente 8 dígitos numéricos.');
      return;
    }
    if (!isValidGponAccess(gponAccess)) {
      setFormError('3. Informe o Acesso GPON no formato A0003GO3P ou 4-VX9U5P9.');
      return;
    }
    if (contactFirstName.trim().length < 2) {
      setFormError('4. Informe o nome de quem atendeu o técnico (mínimo 2 caracteres).');
      return;
    }
    if (contactLastName.trim().length < 2) {
      setFormError('5. Informe o sobrenome de quem atendeu o técnico (mínimo 2 caracteres).');
      return;
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      setFormError('6. Informe o contato telefônico com DDD (ex.: 91999887766).');
      return;
    }
    if (reportedIssue.trim().length < 5) {
      setFormError('7. Descreva o problema reclamado.');
      return;
    }
    if (solutionDescription.trim().length < 5) {
      setFormError('8. Descreva a solução que foi dada ao problema.');
      return;
    }
    if (!closingMaskId) {
      setFormError('9. Selecione a máscara utilizada para encerramento padrão.');
      return;
    }
    if (customerRetained !== 'SIM' && customerRetained !== 'NÃO') {
      setFormError('10. Informe se fidelizou o cliente (SIM ou NÃO).');
      return;
    }
    if (
      !evidences[1] ||
      !evidences[2] ||
      !evidences[3] ||
      !evidences[4] ||
      !evidences[5]
    ) {
      setFormError('11–15. Anexe obrigatoriamente as 5 evidências fotográficas.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await onSubmitOrder({
        sa_number: saDigits,
        reporter_email: reporterEmail,
        gpon_access: gponAccess,
        contact_first_name: contactFirstName,
        contact_last_name: contactLastName,
        contact_phone: phoneDigits,
        reported_issue: reportedIssue,
        solution_description: solutionDescription,
        closing_mask_id: closingMaskId,
        customer_retained: customerRetained,
        evidences: [
          { slot: 1, ...evidences[1] },
          { slot: 2, ...evidences[2] },
          { slot: 3, ...evidences[3] },
          { slot: 4, ...evidences[4] },
          { slot: 5, ...evidences[5] },
        ],
      });
      setCreatedOrder(saved);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao enviar ATV.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrder) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-white p-6 text-center shadow-xs sm:p-8">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" strokeWidth={1.9} />
        <h2 className="mt-4 text-xl font-bold text-[#0F172A]">
          ATV registrada com sucesso
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Os dados e as 5 evidências da{' '}
          <strong className="font-mono font-semibold text-[#0F172A] tabular-nums">
            SA {createdOrder.sa_number}
          </strong>{' '}
          foram enviados para validação do supervisor com o código de máscara{' '}
          <strong className="font-mono font-semibold text-[#0F172A]">
            {createdOrder.mask_code_snapshot}
          </strong>{' '}
          gravado em snapshot.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center sm:gap-3">
          <button
            type="button"
            onClick={() => onOpenSaCard(createdOrder.sa_number)}
            className="h-11 w-full rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8] sm:h-10 sm:w-auto"
          >
            Visualizar Card da SA {createdOrder.sa_number}
          </button>
          <button
            type="button"
            onClick={handleResetForm}
            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:h-10 sm:w-auto"
          >
            Registrar outra ATV
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8" noValidate>
      {/* Section 1: Dados da Atividade e Cliente */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-[#0F172A]">
            01. Identificação da Atividade e Atendimento
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Todos os campos abaixo são obrigatórios. A SA possui exatamente 8 dígitos numéricos.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {/* 1. Identificação do responsável (somente leitura) */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 sm:col-span-2 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                <Lock className="h-3.5 w-3.5 text-[#345578]" aria-hidden="true" />
                1. Responsável pelo encerramento
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Vinculado à sua conta · não editável
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="f-reporter-name"
                  className="block text-xs font-medium text-slate-600"
                >
                  Nome completo
                </label>
                <input
                  id="f-reporter-name"
                  type="text"
                  readOnly
                  aria-readonly="true"
                  tabIndex={-1}
                  value={reporterName}
                  className="h-11 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3.5 text-base font-medium text-slate-700 select-text focus:outline-none sm:text-sm"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="f-email"
                  className="block text-xs font-medium text-slate-600"
                >
                  E-mail
                </label>
                <input
                  id="f-email"
                  type="email"
                  readOnly
                  aria-readonly="true"
                  tabIndex={-1}
                  value={reporterEmail}
                  className="h-11 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3.5 text-base font-medium text-slate-700 select-text focus:outline-none sm:text-sm"
                />
              </div>
            </div>
          </div>

          {/* 2. SA da Atividade */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="f-sa" className="block text-sm font-medium text-slate-800">
                2. SA da Atividade *
              </label>
              <span
                className={`font-mono text-xs tabular-nums ${
                  saDigits.length === 8 ? 'font-semibold text-emerald-700' : 'text-slate-500'
                }`}
              >
                {saDigits.length}/8 dígitos
              </span>
            </div>
            <input
              id="f-sa"
              type="text"
              inputMode="numeric"
              maxLength={8}
              required
              value={saNumber}
              onChange={(e) => setSaNumber(onlyDigits(e.target.value).slice(0, 8))}
              placeholder="Ex.: 84521094"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-base font-medium tracking-wider text-[#0F172A] tabular-nums placeholder:font-sans placeholder:text-sm placeholder:tracking-normal focus:border-[#2563EB]"
            />
          </div>

          {/* 3. Acesso GPON */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="f-gpon" className="block text-sm font-medium text-slate-800">
                3. Acesso GPON da Atividade *
              </label>
              <span
                className={`font-mono text-xs tabular-nums ${
                  isValidGponAccess(gponAccess)
                    ? 'font-semibold text-emerald-700'
                    : gponAccess.length === 9
                      ? 'font-semibold text-[#C62828]'
                      : 'text-slate-500'
                }`}
              >
                {isValidGponAccess(gponAccess)
                  ? 'Formato válido'
                  : gponAccess.length === 9
                    ? 'Formato inválido'
                    : `${gponAccess.length}/9`}
              </span>
            </div>
            <input
              id="f-gpon"
              type="text"
              maxLength={9}
              required
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              value={gponAccess}
              onChange={(e) => setGponAccess(sanitizeGponAccess(e.target.value))}
              placeholder="A0003GO3P ou 4-VX9U5P9"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-base uppercase tracking-wider text-[#0F172A] placeholder:font-sans placeholder:text-sm placeholder:normal-case placeholder:tracking-normal focus:border-[#2563EB]"
            />
            <p className="text-[11px] text-slate-500">
              Formatos aceitos:{' '}
              <span className="font-mono font-medium text-slate-700">A0003GO3P</span> ou{' '}
              <span className="font-mono font-medium text-slate-700">4-VX9U5P9</span>
            </p>
          </div>

          {/* 4. Nome de quem atendeu */}
          <div className="space-y-1.5">
            <label htmlFor="f-contact-first" className="block text-sm font-medium text-slate-800">
              4. Nome de quem atendeu o técnico *
            </label>
            <input
              id="f-contact-first"
              type="text"
              required
              autoComplete="given-name"
              value={contactFirstName}
              onChange={(e) => setContactFirstName(e.target.value)}
              placeholder="Ex.: Ana"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
            />
          </div>

          {/* 5. Sobrenome de quem atendeu */}
          <div className="space-y-1.5">
            <label htmlFor="f-contact-last" className="block text-sm font-medium text-slate-800">
              5. Sobrenome de quem atendeu o técnico *
            </label>
            <input
              id="f-contact-last"
              type="text"
              required
              autoComplete="family-name"
              value={contactLastName}
              onChange={(e) => setContactLastName(e.target.value)}
              placeholder="Ex.: Monteiro"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
            />
          </div>

          {/* 6. Contato telefônico */}
          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="f-contact-phone" className="block text-sm font-medium text-slate-800">
                6. Contato de quem atendeu *
              </label>
              {phoneDigits.length >= 10 && (
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {formatPhone(phoneDigits)}
                </span>
              )}
            </div>
            <input
              id="f-contact-phone"
              type="tel"
              inputMode="numeric"
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(onlyDigits(e.target.value).slice(0, 11))}
              placeholder="91999887766"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-base text-[#0F172A] tabular-nums placeholder:font-sans focus:border-[#2563EB] sm:text-sm"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Diagnóstico, Solução e Encerramento */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-[#0F172A]">
            02. Relato Técnico e Máscara de Encerramento
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            O catálogo abaixo exibe apenas máscaras ativas. O código e rótulo são gravados em snapshot permanente na ATV.
          </p>
        </div>

        <div className="space-y-4 sm:space-y-5">
          {/* 7. Problema reclamado */}
          <div className="space-y-1.5">
            <label htmlFor="f-issue" className="block text-sm font-medium text-slate-800">
              7. Problema reclamado *
            </label>
            <textarea
              id="f-issue"
              rows={3}
              required
              value={reportedIssue}
              onChange={(e) => setReportedIssue(e.target.value)}
              placeholder="Descreva o motivo inicial relatado pelo cliente no chamado."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
            />
          </div>

          {/* 8. Solução aplicada */}
          <div className="space-y-1.5">
            <label htmlFor="f-solution" className="block text-sm font-medium text-slate-800">
              8. Solução que foi dada ao problema *
            </label>
            <textarea
              id="f-solution"
              rows={3}
              required
              value={solutionDescription}
              onChange={(e) => setSolutionDescription(e.target.value)}
              placeholder="Descreva o reparo técnico executado, medições ópticas e testes realizados."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
            {/* 9. Máscara de encerramento */}
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="f-mask" className="block text-sm font-medium text-slate-800">
                9. Máscara usada com código para encerramento padrão *
              </label>
              <select
                id="f-mask"
                required
                value={closingMaskId}
                onChange={(e) => setClosingMaskId(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-[#0F172A] focus:border-[#2563EB] sm:text-sm"
              >
                <option value="">Selecione uma máscara ativa...</option>
                {activeMasks.map((mask) => (
                  <option key={mask.id} value={mask.id}>
                    {mask.full_label}
                  </option>
                ))}
              </select>
            </div>

            {/* 10. Fidelizou cliente */}
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-slate-800">
                10. Fidelizou cliente *
              </span>
              <div className="grid h-11 grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                {(['SIM', 'NÃO'] as CustomerRetained[]).map((option) => {
                  const selected = customerRetained === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setCustomerRetained(option)}
                      aria-pressed={selected}
                      className={`rounded-md text-sm font-semibold transition-colors ${
                        selected
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: 5 Mandatory Evidences */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-5 flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              03. Evidências Fotográficas Obrigatórias (5 fotos)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Aceita captura direta pela câmera no celular ou seleção de arquivos de imagem.
            </p>
          </div>
          {!isSupabaseMode && (
            <button
              type="button"
              onClick={handleFillSamplePhotos}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap sm:h-9 sm:w-auto"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Preencher fotos de exemplo
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {EVIDENCE_REQUIREMENTS.map((req) => {
            const draft = evidences[req.slot];
            const isUploading = uploadingSlot === req.slot;
            const fieldNumber = 10 + req.slot;

            return (
              <div
                key={req.slot}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5"
              >
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    {fieldNumber}. Evidência {req.slot} — {req.shortLabel} *
                  </h3>
                  <p className="text-xs leading-snug text-slate-500">{req.description}</p>
                </div>

                {draft ? (
                  <div className="space-y-2">
                    <div className="aspect-[4/3] w-full overflow-hidden rounded-md border border-slate-200 bg-white">
                      <EvidenceImage
                        src={draft.storage_path}
                        alt={req.title}
                        fallbackLabel={req.shortLabel}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-slate-600">
                        {draft.file_name}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEvidences((prev) => ({ ...prev, [req.slot]: null }))
                        }
                        aria-label={`Remover Evidência ${req.slot}`}
                        className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#C62828] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Trocar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-md border border-dashed border-slate-300 bg-white px-3 text-center">
                    {isUploading ? (
                      <span className="text-xs font-medium text-[#2563EB]">
                        Processando imagem...
                      </span>
                    ) : (
                      <>
                        <div className="flex w-full max-w-[230px] items-center justify-center gap-2">
                          <label className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#2563EB] hover:bg-blue-50/40 whitespace-nowrap">
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              capture="environment"
                              className="sr-only"
                              disabled={isUploading}
                              onChange={(e) => handleFileSelected(req.slot, e)}
                            />
                            <Camera className="h-4 w-4 text-[#2563EB]" />
                            <span>Câmera</span>
                          </label>

                          <label className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#2563EB] hover:bg-blue-50/40 whitespace-nowrap">
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              disabled={isUploading}
                              onChange={(e) => handleFileSelected(req.slot, e)}
                            />
                            <Upload className="h-4 w-4 text-[#345578]" />
                            <span>Galeria</span>
                          </label>
                        </div>
                        <span className="text-[11px] text-slate-400">JPG, PNG ou WebP</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Error & Submit Footer */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 flex-1">
          {formError ? (
            <p role="alert" className="text-sm font-semibold text-[#C62828]">
              {formError}
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              Confira se os 15 campos estão preenchidos e as 5 fotos estão nítidas antes de enviar.
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting || uploadingSlot !== null}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60 whitespace-nowrap shrink-0 sm:w-auto"
        >
          <Send className="h-4 w-4" />
          {submitting ? 'Enviando ATV...' : 'Enviar ATV para validação'}
        </button>
      </div>
    </form>
  );
}

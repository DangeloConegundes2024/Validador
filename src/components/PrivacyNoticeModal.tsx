import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, X } from 'lucide-react';

interface PrivacyNoticeModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyNoticeModal({ open, onClose }: PrivacyNoticeModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lgpd-modal-title"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F172A]/65 p-4 pt-4 sm:items-center sm:pt-4"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl animate-enter sm:my-auto sm:max-h-[calc(100dvh-3rem)]">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
            <h2 id="lgpd-modal-title" className="text-base font-bold text-[#0F172A]">
              Aviso de Privacidade e LGPD
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar aviso de privacidade"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm leading-relaxed text-slate-700">
          <p>
            O <strong>Validador</strong> (produzido por <strong>Origin Studio</strong>) trata
            dados pessoais exclusivamente para registrar, comprovar e auditar reparos técnicos
            de campo concluídos com sucesso, em conformidade com a{' '}
            <strong>Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD)</strong>.
          </p>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              1. Dados coletados e finalidade
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600 sm:text-sm">
              <li>
                <strong>Colaboradores (técnicos, supervisores, coordenadores e administradores):</strong>{' '}
                nome completo, e-mail corporativo, perfil de acesso e vínculo de equipe — para
                autenticação, controle de permissões e rastreabilidade dos envios e validações.
              </li>
              <li>
                <strong>Atendimento ao cliente final:</strong> nome/sobrenome e telefone de quem
                recebeu o técnico, número da SA, acesso GPON, relato técnico e 5 evidências
                fotográficas (que podem conter geolocalização e data/hora carimbadas) — para
                comprovação de serviço, auditoria operacional e garantia da qualidade.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              2. Bases legais propostas (sujeitas à validação jurídica do controlador)
            </h3>
            <p className="text-xs text-slate-600 sm:text-sm">
              Execução de contrato ou procedimentos preliminares relacionados ao serviço prestado
              (Art. 7º, V), cumprimento de obrigação legal ou regulatória (Art. 7º, II),
              exercício regular de direitos (Art. 7º, VI) e legítimo interesse do controlador para
              prevenção a fraudes e auditoria de qualidade (Art. 7º, IX).
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              3. Medidas de segurança e acesso
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600 sm:text-sm">
              <li>Transmissão criptografada (HTTPS/TLS) e armazenamento privado das fotos com links temporários.</li>
              <li>Controle de acesso por perfil e equipe diretamente no banco de dados (Row Level Security).</li>
              <li>Telefones exibidos de forma mascarada por padrão para reduzir exposição acidental.</li>
              <li>Reenvio de imagens com validação de tipo/tamanho e remoção de metadados ocultos (EXIF).</li>
              <li>Registro de auditoria para alterações críticas de contas, validações e catálogo.</li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              4. Retenção, compartilhamento e direitos do titular
            </h3>
            <p className="text-xs text-slate-600 sm:text-sm">
              Os dados são processados utilizando infraestrutura de hospedagem (Cloudflare),
              banco/autenticação/armazenamento privado (Supabase) e envio de e-mails
              transacionais (Resend). Os prazos de retenção e descarte devem seguir a política
              interna e obrigações contratuais/regulatórias do controlador.
            </p>
            <p className="text-xs text-slate-600 sm:text-sm">
              Para exercer os direitos previstos no <strong>Art. 18 da LGPD</strong> (confirmação,
              acesso, correção, anonimização, portabilidade ou eliminação quando aplicável),
              procure o administrador responsável pela operação ou o encarregado (DPO) designado
              pela organização.
            </p>
          </section>

          <div className="flex justify-end border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Entendi
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

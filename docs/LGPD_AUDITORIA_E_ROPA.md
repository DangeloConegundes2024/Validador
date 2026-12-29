# Inventário de Dados Pessoais (ROPA), Segurança e Adequação LGPD — Validador

> **Aviso importante:** Este documento oferece mapeamento técnico e diretrizes de proteção de dados (Lei nº 13.709/2018 — LGPD). As bases legais, prazos exatos de retenção e designação de Encarregado (DPO) **devem ser validados pelo setor jurídico / controlador da operação**.

## 1. Arquitetura e Operadores

| Componente | Serviço | Função | Região / Observação |
|---|---|---|---|
| Hospedagem Web (SPA) | Cloudflare Workers Static Assets | Entrega HTTPS/TLS e cabeçalhos de segurança (`public/_headers`) | Global (edge) |
| Autenticação, Banco e Arquivos | Supabase (`Auth`, `PostgreSQL`, `Storage` privado) | Perfis, ATVs, evidências privadas e trilha de auditoria | Verificar região no painel Supabase |
| Envio de E-mail Transacional | Resend (SMTP customizado) | Códigos OTP de recuperação de senha (`originstudio.com.br`) | Verificar DPA do provedor |

---

## 2. Inventário de Dados Pessoais (ROPA)

| Categoria | Dados coletados | Sensível? | Origem | Finalidade | Base legal proposta *(validar com jurídico)* | Armazenamento | Compartilhamento | Retenção sugerida *(definir política)* |
|---|---|---|---|---|---|---|---|---|
| Colaboradores (`profiles` / `auth.users`) | Nome completo, e-mail corporativo, perfil/role, equipe, status ativo, hash de senha (gerenciado pelo Supabase Auth) | Não | Cadastro administrativo (`ADM Senhor` / `Coordenador` / `Supervisor`) | Autenticação, controle de acesso (RBAC), atribuição de equipe e rastreabilidade | Art. 7º, V (Execução de contrato) e IX (Legítimo interesse) | Supabase (`auth.users`, `public.profiles`) | Resend (e-mail para envio de OTP) | Vigência do vínculo + prazo legal/trabalhista aplicável |
| Atendimento ao cliente (`service_orders`) | Nome e sobrenome de quem atendeu, telefone de contato, nº da SA, acesso GPON, relato do problema, solução aplicada | Não | Preenchimento pelo técnico de campo no encerramento da ATV | Comprovação técnica do reparo, auditoria de qualidade e atendimento posterior | Art. 7º, V (Execução de contrato), VI (Exercício regular de direitos) e IX (Legítimo interesse) | Supabase (`public.service_orders`) | Nenhum terceiro externo além dos operadores de infraestrutura | Conforme obrigação contratual/regulatória (ex.: 1–5 anos) e descarte/anonimização após o prazo |
| Evidências fotográficas (`service_order_evidences` + Storage `atv-photos`) | 5 fotos (etiqueta do modem, velocidade, modem instalado, potência da caixa, potência do cliente) — **podem conter geolocalização e data/hora carimbadas na imagem** | Possível exposição acidental de terceiros/ambiente doméstico no enquadramento | Câmera / galeria do técnico de campo | Comprovação técnica, prevenção a fraudes e auditoria de qualidade | Art. 7º, V, VI e IX | Bucket **privado** `atv-photos` (URLs assinadas de 1 hora; metadados EXIF removidos no envio) | Nenhum terceiro externo além do operador Supabase | Mesmo prazo da ordem de serviço; excluir objeto do Storage ao eliminar a ATV |
| Logs de auditoria (`audit_logs`) | UUID do ator, tipo de ação, ID do registro, código da máscara, flags de mudança (sem senhas, tokens ou telefones) | Não | Triggers automáticos no PostgreSQL | Rastreabilidade, resposta a incidentes e prestação de contas (LGPD Art. 37) | Art. 7º, II (Obrigação legal) e IX (Legítimo interesse / segurança) | Supabase (`public.audit_logs`, leitura restrita a `admin_lord`) | Nenhum | Mínimo 6 meses a 5 anos conforme política de segurança |

---

## 3. Riscos e Minimização de Dados

- **Minimização aplicada:** o app não coleta CPF, RG, endereço residencial digitado, data de nascimento, biometria nem dados de pagamento.
- **Mascaramento de telefone:** a interface exibe o telefone de contato mascarado por padrão (`(91) •••••-1107`) com botão explícito para revelar ou copiar quando necessário.
- **Fotos de campo (atenção operacional):** orientar técnicos a enquadrar apenas equipamentos/telas/etiquetas, evitando fotografar rostos de clientes, documentos ou informações privadas da residência.
- **Re-codificação de imagens:** o upload via formulário recodifica para JPEG no navegador, removendo metadados EXIF ocultos e preservando apenas o que está visível na imagem (ex.: carimbo exigido de geolocalização/data).
- **Retenção e exclusão:** não há exclusão automática de registros existentes; antes de excluir ATVs antigas, validar obrigações contratuais/regulatórias e remover os arquivos correspondentes no bucket `atv-photos`.

---

## 4. Ações Manuais Obrigatórias no Painel (Fora do Repositório)

Como o agente não possui acesso direto às configurações administrativas da sua conta Supabase / Cloudflare / Resend, execute manualmente:

1. **Executar a migration de hardening no Supabase (SQL Editor):**
   - Execute o conteúdo completo de `supabase/security_lgpd_migration.sql` (não destrutivo; contém instruções de rollback comentadas no final).
   - **Antes de aplicar**, gere um backup / snapshot pelo painel **Supabase → Database → Backups**.
2. **Ativar MFA (Autenticação em 2 fatores) para contas administrativas:**
   - **Supabase Dashboard**, **Cloudflare**, **GitHub** e **Resend** — ative 2FA/TOTP obrigatório na conta proprietária.
3. **Configurar políticas de Auth no Supabase (`Authentication → Providers → Email / Policies`):**
   - Senha mínima: **8 caracteres** + letras maiúsculas, minúsculas e números.
   - Ativar **Leaked Password Protection** (se disponível no plano).
   - Conferir **Authentication → URL Configuration**: `Site URL` e `Redirect URLs` contendo apenas domínios oficiais (`https://validador.originstudio.com.br` e/ou `https://validador.drcconegundes.workers.dev`).
   - Revisar tempo de expiração de sessão/JWT (`JWT Expiry` sugerido: `3600s` e refresh token rotation ativado).
4. **Verificar Backups e Restauração (`Supabase → Database → Backups`):**
   - Confirmar política de backups diários (e PITR se contratado) e documentar teste periódico de restauração em ambiente separado.
5. **Confirmar Modo TLS e HSTS na Cloudflare:**
   - Em **SSL/TLS → Overview**: usar modo **Full (strict)**.
   - Confirmar **Always Use HTTPS** ativado após `originstudio.com.br` ficar `Active`.
6. **Publicar `public/_headers` via GitHub:**
   - Ao enviar as alterações para o GitHub, a Cloudflare Workers publica automaticamente os cabeçalhos HTTP de segurança (`CSP`, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
7. **DMARC no DNS da Cloudflare (recomendado para e-mails):**
   - Adicionar registro `TXT` | Nome: `_dmarc` | Valor: `v=DMARC1; p=none;` (evoluir para `p=quarantine` após validar entregabilidade).
8. **Designar Encarregado (DPO) e Canal de Direitos do Titular (LGPD Art. 18 & 41):**
   - Definir e divulgar o e-mail de contato oficial para solicitações de acesso, correção ou eliminação de dados.

---

## 5. Plano de Resposta a Incidentes (Resumo Operacional)

1. **Contenção:** inativar imediatamente contas comprometidas (`profiles.is_active = false`), revogar sessões no Supabase Auth e rotacionar chaves/senhas SMTP no Resend/Supabase se houver suspeita de exposição.
2. **Investigação:** consultar `public.audit_logs` e logs do Supabase Auth/Storage para identificar escopo, período e registros afetados.
3. **Avaliação LGPD:** avaliar risco relevante ou dano aos titulares; caso aplicável, comunicar a **ANPD** e os titulares afetados dentro do prazo regulatório vigente (Resolução CD/ANPD nº 15/2024 — 3 dias úteis).
4. **Recuperação e prevenção:** restaurar backup íntegro em homologação se necessário, corrigir a causa raiz e registrar lições aprendidas.

# Project memory

## Product intent & audience

- Projeto Next.js em fase inicial; funcionalidades e público-alvo ainda não definidos.
- Usuário se comunica em português; manter respostas nesse idioma.

## Brand personality & voice

- (Ainda não definido)

## Visual design & UX direction

- (Ainda não definido)

## Decisions, constraints & rationale

- Framework: Next.js.
- Instruções globais do usuário residem em `.bolt/prompt`; não duplicá-las aqui.
- Ambiente/plataforma não suporta o modo de dev Turbopack do Next.js; projeto configurado para usar Webpack (modo compatível).
- Dependências do projeto requerem workspace configurado corretamente (uma entrada ausente na config de workspace chegou a bloquear a instalação; já corrigida).
- Build de verificação passou após essas correções.

## Open questions & assumptions

- Qual o objetivo do app e o público-alvo?
- Preferências de design, identidade visual ou bibliotecas de UI?
- Requisitos de autenticação ou banco de dados ainda não especificados.
- Confirmar se o preview carrega corretamente após as correções.
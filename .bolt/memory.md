# Project memory

## Product intent & audience

- Projeto Next.js em fase inicial; funcionalidades e público-alvo ainda não definidos.
- Usuário se comunica em português; manter respostas nesse idioma.

## Brand personality & voice

- (Ainda não definido)

## Visual design & UX direction

- (Ainda não definido)

## Decisions, constraints & rationale

- Framework: Next.js, migrado da v15→v16→voltou para **Next.js 15**.
- Ambiente/plataforma não suporta Turbopack; Next 16 travava a inicialização do preview. Next 15 usa Webpack por padrão e funciona tanto no comando do ambiente (`next dev` direto) quanto nos scripts do projeto.
- Instruções globais do usuário residem em `.bolt/prompt`; não duplicá-las aqui.
- Workspace configurado corretamente (entrada ausente chegou a bloquear instalação; já corrigida).
- Build de verificação passou após as correções.

## Open questions & assumptions

- Qual o objetivo do app e o público-alvo?
- Preferências de design, identidade visual ou bibliotecas de UI?
- Requisitos de autenticação ou banco de dados ainda não especificados.
- Confirmar se o preview carrega após downgrade para Next 15 (usuário ainda não confirmou).
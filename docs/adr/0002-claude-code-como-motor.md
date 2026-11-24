# O Agente pensa pelo Claude Code local, com a assinatura do usuário

O servidor local do Aether chama o Claude Code instalado na máquina em modo não interativo (`claude -p`) para o chat e para as Rotinas, usando o login da assinatura em vez de chave de API. É o único caminho que a documentação sustenta para gastar a assinatura: o Agent SDK pede chave de API e a documentação proíbe oferecer login do claude.ai em produtos feitos com ele; as rotinas na nuvem da Anthropic não alcançam arquivos locais.

## Consequences

- O Aether só pensa com o computador ligado e o login válido; é um app local de um usuário só e não pode ser hospedado para terceiros desse jeito.
- Rotinas gastam a mesma cota da assinatura que o uso normal do Claude Code, então a frequência delas é limitada.
- `ANTHROPIC_API_KEY` não pode estar definida no ambiente do servidor, senão o uso passa a ser cobrado por token.
- O agendamento é do próprio Aether; rodar `claude -p` por agendador não é uma receita documentada.

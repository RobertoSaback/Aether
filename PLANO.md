# Plano do Aether

Assistente pessoal de um usuário só, local, sobre um cofre de notas do Obsidian. Os termos em maiúscula estão no
[GLOSSARY.md](GLOSSARY.md); o porquê das decisões está em [docs/adr/](docs/adr/).

## Como funciona

- **Onde roda:** no computador do usuário. Um servidor local (TypeScript no Bun) serve a página e fala com o Agente. Inicia
  sozinho ao ligar o computador. Começa no Linux.
- **Notas:** o Cofre fica em `~/Notas`. O Aether lê e escreve os arquivos direto, sem banco próprio.
- **Agente:** o servidor chama o Claude Code local em modo não interativo, com a assinatura do usuário. Sonnet por padrão; o chat
  tem um seletor para um modelo maior.
- **Limites do Agente:** lê e edita só dentro do Cofre, pesquisa na web e usa as Conexões. Não roda comandos. Sozinho, só
  escreve nas pastas dele; o resto vira Proposta.
- **Página:** HTML, CSS e JavaScript puros, no estilo da tela inicial já aprovada (`app/`).

## Pastas do Cofre

| Pasta | O que guarda |
| --- | --- |
| `Aether/Habilidades/` | Uma Habilidade por arquivo |
| `Aether/Conversas/` | Uma Conversa por dia (fora do Prisma) |
| `Aether/Rotinas/` | O resultado de cada Rotina (resumos, revisões) |
| `Aether/Propostas/` | Propostas esperando aceite |
| `Entrevistas/` | Um Processo por pasta, com o Dossiê |
| `Projetos/` | Notas com `tipo: projeto` |

## Telas

| Tela | O que tem |
| --- | --- |
| **Início** | A tela atual, com dados reais: calendário, notas importantes, Projetos, Prisma, Habilidades, lista de notas, chat e a lista de Propostas |
| **Entrevistas** | Os Processos, a Etapa em que cada um está e, ao abrir um, o Dossiê |
| **Rotinas** | O que roda, quando rodou, o que produziu e quanto gastou |
| **Habilidades** | A lista de Habilidades e as Conexões que cada uma usa |

O menu antigo (Pensar, Organizar, Criar, Evoluir) sai.

## O Prisma

- As Camadas são as 30 Notas modificadas mais recentemente; as demais ficam na Base. Conversas não viram Camada.
- Enquanto o Agente escreve uma resposta, o Prisma inteiro pulsa de leve e as Camadas das notas que ele lê ou cita acendem
  mais forte. Ao terminar, o brilho volta ao normal e as Camadas citadas ficam selecionadas.
- O contador "vetores" vira "ligações": a contagem real de links entre notas.
- Clicar numa Habilidade acende as Camadas das notas em que ela foi usada. A coluna mostra as três mais usadas.

## Entrevistas

- Um **Processo** guarda empresa, vaga, país, moeda, modalidade (remoto, híbrido, presencial), Etapas e Desfecho. O usuário se
  candidata no Brasil e no exterior, então país e moeda são sempre preenchidos.
- As **Etapas** nascem da lista padrão (triagem, técnica, code review, final, proposta) e podem ser acrescentadas, tiradas e
  reordenadas em cada Processo.
- O **Desfecho** é contratado, recusado ou desistência.
- O **Dossiê** é montado pelo Agente: artigos sobre a empresa, faixa salarial, perguntas prováveis e as anotações do usuário.
  Toda faixa salarial traz a fonte, o país e a moeda.

## Rotinas

| Rotina | Quando | O que faz | Fase |
| --- | --- | --- | --- |
| Resumo da manhã | Todo dia, 8h | Etapas próximas, notas importantes paradas, Projetos parados; a agenda do dia entra quando houver a Conexão de calendário. Abre a Conversa do dia | 4 |
| Dossiê em dia | Todo dia, só com Processo ativo | Notícias novas da empresa; lembrete de preparo 2 dias antes de cada Etapa | 4 |
| Ligações entre notas | A cada poucas horas | Propõe links entre notas novas e antigas | Depois |
| Revisão semanal | Domingo | O que entrou, o que parou, o que virou Projeto | Depois |

Uma Rotina perdida com o computador desligado roda uma vez ao ligar. As duas últimas só entram depois de medir o gasto de cota
das duas primeiras.

## Conexões

**Pendente.** Nenhuma Conexão será ligada agora; o usuário decide quando ligar cada uma. O Aether é construído para funcionar
sem elas e ganhar cada uma depois, sem refazer telas.

| Conexão candidata | Para quê | Enquanto não existe |
| --- | --- | --- |
| Google Calendar | Compromissos no calendário da tela inicial e no resumo da manhã | O calendário mostra só as datas das notas e das Etapas |
| Gmail | Achar convites de entrevista | O usuário cadastra Processos e Etapas à mão ou pelo chat |
| Firecrawl | Ler páginas que a busca embutida não consegue | O Dossiê usa só a busca embutida |

Notas e busca na web não precisam de Conexão.

## Fases

Cada fase termina com uma aprovação do usuário.

1. **Servidor e Cofre (feita e aprovada).** Criar o Cofre em `~/Notas` com as pastas e notas de exemplo. O Prisma, a lista de notas, as notas
   importantes e os Projetos mostram notas reais. "Nova nota" cria um arquivo.
2. **Chat de verdade (feita e aprovada).** O Agente responde pelo Claude Code, lê e cria notas, a resposta aparece ao vivo e o Prisma brilha
   enquanto ele fala. Conversas salvas por dia.
3. **Entrevistas (feita, aguardando aprovação).** Tela de Processos, Etapas e Dossiê.
4. **Rotinas e Propostas.** Agendador, as duas primeiras Rotinas, tela de Rotinas, lista de Propostas, início automático.
5. **Habilidades.** Habilidades como arquivos no Cofre e tela de Habilidades, que já lista as Conexões como "não ligada".

As Conexões ficam fora das fases, pendentes da decisão do usuário.

## Confirmado na construção

- O servidor vê cada arquivo que o Agente lê ou escreve durante a resposta, e é assim que as Camadas acendem.
- O Agente fica preso ao Cofre: nos testes, ler e escrever fora dele foi negado.
- Montar um Dossiê levou 41 segundos e gastou o equivalente a 15 centavos de dólar da cota.
- Uma pergunta simples ao Sonnet gastou o equivalente a 2 a 3 centavos de dólar da cota.

## A confirmar durante a construção

- Quando as Conexões forem ligadas: se os conectores de Calendar e Gmail da conta funcionam no modo não interativo; se não,
  usar um servidor MCP local do Google.
- Quanto de cota cada Rotina gasta, e se execuções simultâneas dividem o mesmo limite.

## Fora do plano por enquanto

Voz sintetizada, Windows, sincronização do Cofre entre máquinas, busca por vetores, uso por mais de uma pessoa.

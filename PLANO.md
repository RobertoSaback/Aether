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

| Rotina | Quando | O que faz | Estado |
| --- | --- | --- | --- |
| Buscas de oportunidades | Todo dia, 7h30 | Roda cada Busca guardada e marca as Oportunidades novas | Feita |
| Dossiê em dia | Todo dia, 7h45 | Atualiza o Dossiê dos Processos com Etapa marcada para hoje ou os próximos 2 dias | Feita |
| Resumo da manhã | Todo dia, 8h | Etapas próximas, o que está parado e as novidades; abre a Conversa do dia e pode deixar até 2 Propostas | Feita |
| Ligações entre notas | A cada poucas horas | Propõe links entre notas novas e antigas | Depois |
| Revisão semanal | Domingo | O que entrou, o que parou, o que virou Projeto | Depois |

O Dossiê em dia não roda todo dia para todo Processo ativo, como no desenho inicial: só nos dias que antecedem uma Etapa com
data. Num mês com 4 etapas isso reduz o uso de cerca de US$ 9 equivalentes para cerca de US$ 1,20.

Uma Rotina perdida com o computador desligado roda uma vez ao ligar. As duas últimas só entram depois de medir o gasto de cota
das duas primeiras.

## Oportunidades e Viagens

Dois fluxos acrescentados depois da Fase 3, cada um com tela própria no menu e início também pelo chat. As decisões estão
em [docs/adr/0006](docs/adr/0006-oportunidades-e-viagens-sem-conexoes.md).

- **Preferências:** uma nota, `Aether/Preferências.md`, com as seções Trabalho e Viagens. Toda Busca e toda Consulta parte
  dela e pode ser ajustada só para aquela vez.
- **Oportunidades:** Buscas guardadas em `Oportunidades/`. Cada execução devolve até 8 Oportunidades por Aderência (alta,
  média, baixa, com o motivo), sem duplicatas e com os dados ausentes marcados. Cada uma pode ser guardada, descartada (não
  volta mais) ou virar Processo. O fluxo é só de leitura: o Aether nunca se candidata.
- **Viagens:** Consultas na hora e Rotas acompanhadas com Teto, em `Viagens/`. Sem fonte de preços, a Consulta funciona em
  modo de Referência: link pronto para o Google Flights e faixas de preço com fonte e data, sempre marcadas como não atuais.
  Compras ficam com o usuário.
- **Avisos:** canal único dentro do Aether (ponto no menu, marca de "novo" na tela, seção no resumo da manhã). Oportunidade
  nova só avisa com Aderência alta ou média, uma vez. Rota avisa quando o preço chega ao Teto ou cai 10% desde o último
  Aviso, e só de novo se cair mais.

Feito: Preferências, as duas telas e o início pelo chat, tudo sob demanda. Entram com a Fase 4: Buscas
rodando uma vez por dia e os Avisos.

## Conexões

**Pendente.** Nenhuma Conexão será ligada agora; o usuário decide quando ligar cada uma. O Aether é construído para funcionar
sem elas e ganhar cada uma depois, sem refazer telas.

| Conexão candidata | Para quê | O que exige | Enquanto não existe |
| --- | --- | --- | --- |
| Google Calendar | Compromissos no calendário e no resumo da manhã | Conectar em claude.ai | O calendário mostra só as datas das notas e das Etapas |
| Gmail | Convites de entrevista; alertas do LinkedIn e do Google Flights | Conectar em claude.ai | Cadastro à mão; alertas lidos pelo usuário no e-mail |
| SerpApi | Preços atuais de passagens, faixa típica, histórico e calendário | Uma chave; grátis até 250 consultas por mês | Consulta em modo de Referência; Rotas aguardando fonte |
| Upwork (MCP oficial) | Busca de freelas com o perfil do usuário | Um login no navegador | Busca pela web, só em páginas públicas |
| Firecrawl | Ler páginas que a busca embutida não consegue | Uma chave | Só a busca embutida |

O MCP do Upwork tem ferramentas que enviam propostas e gastam Connects: ao ligá-lo, liberar só as de busca e leitura. Uma
fonte não oficial diz que os termos do Upwork proíbem monitoramento contínuo; conferir no texto oficial antes de pôr o
Upwork numa Rotina. O MCP do Skyscanner é só para parceiros aprovados e ficou de fora.

Notas e busca na web não precisam de Conexão.

## Fases

Cada fase termina com uma aprovação do usuário.

1. **Servidor e Cofre (feita e aprovada).** Criar o Cofre em `~/Notas` com as pastas e notas de exemplo. O Prisma, a lista de notas, as notas
   importantes e os Projetos mostram notas reais. "Nova nota" cria um arquivo.
2. **Chat de verdade (feita e aprovada).** O Agente responde pelo Claude Code, lê e cria notas, a resposta aparece ao vivo e o Prisma brilha
   enquanto ele fala. Conversas salvas por dia.
3. **Entrevistas (feita e aprovada).** Tela de Processos, Etapas e Dossiê.
4. **Rotinas e Propostas (feita e aprovada).** Agendador, as duas primeiras Rotinas, tela de Rotinas, lista de Propostas, início automático.
5. **Habilidades (feita, aguardando aprovação).** Habilidades como arquivos no Cofre e tela de Habilidades, que já lista as Conexões como "não ligada".

As Conexões ficam fora das fases, pendentes da decisão do usuário.

## Confirmado na construção

- O servidor vê cada arquivo que o Agente lê ou escreve durante a resposta, e é assim que as Camadas acendem.
- O Agente fica preso ao Cofre: nos testes, ler e escrever fora dele foi negado.
- O Agente leu sozinho a Habilidade certa quando o pedido combinava (e nenhuma quando não combinava), depois de a regra virar obrigatória; com a regra branda ele respondia sem abrir o arquivo.
- O Resumo da manhã levou 5 segundos e 2 centavos. O agendador disparou sozinho uma Rotina na hora marcada e não a repetiu.
- Numa Rotina, o Agente foi barrado ao editar e ao criar notas do usuário, e conseguiu escrever em `Aether/` e num Dossiê.
- Uma Busca de oportunidades levou 39 segundos e 13 centavos; uma Consulta de passagens, 36 segundos e 11 centavos.
- O link gerado para o Google Flights abre a busca certa, com origem, destino, datas e moeda.
- Sites de vagas costumam barrar a leitura automática: a Busca pela web acha poucos anúncios e nem sempre consegue abri-los.
- Montar um Dossiê levou 41 segundos e gastou o equivalente a 15 centavos de dólar da cota.
- Uma pergunta simples ao Sonnet gastou o equivalente a 2 a 3 centavos de dólar da cota.

## A confirmar durante a construção

- Quando as Conexões forem ligadas: se os conectores de Calendar e Gmail da conta funcionam no modo não interativo; se não,
  usar um servidor MCP local do Google.
- Quanto de cota cada Rotina gasta, e se execuções simultâneas dividem o mesmo limite.

## Fora do plano por enquanto

Voz sintetizada, Windows, sincronização do Cofre entre máquinas, busca por vetores, uso por mais de uma pessoa.

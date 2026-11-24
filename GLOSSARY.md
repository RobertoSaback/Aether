# Aether

Assistente pessoal de um usuário só, que organiza ideias sobre um cofre de notas e mostra o conhecimento como um prisma de camadas.

## Language

### Conhecimento

**Cofre**:
A pasta de arquivos de texto que guarda todas as notas; é a única fonte da verdade do Aether.
_Avoid_: banco de notas, base, vault

**Nota**:
Um arquivo de texto do Cofre, escrito pelo usuário ou pelo Agente.
_Avoid_: documento, item, registro

**Camada**:
Uma Nota visível no Prisma. Só as notas modificadas mais recentemente viram camadas; as demais ficam na Base.
_Avoid_: layer, fatia, nível

**Prisma**:
A forma central da tela, feita de Camadas empilhadas da mais antiga (embaixo) à mais recente (em cima).
_Avoid_: core, cubo, torre

**Base**:
A parte de baixo do Prisma que representa todas as Notas que não são Camadas no momento.
_Avoid_: arquivo, resto

**Projeto**:
Uma Nota marcada como projeto, cujo andamento é a proporção de tarefas concluídas dentro dela.

### Agente

**Agente**:
A parte pensante do Aether, que conversa com o usuário e executa Rotinas.
_Avoid_: bot, assistente, IA

**Rotina**:
Um trabalho que o Agente faz sozinho em horário marcado, sem o usuário presente.
_Avoid_: job, tarefa agendada, cron

**Proposta**:
Uma mudança em notas do usuário sugerida pelo Agente, que só vale depois de aceita.
_Avoid_: sugestão, pendência

**Conversa**:
A troca de mensagens de um dia entre o usuário e o Agente, guardada no Cofre mas nunca mostrada como Camada.
_Avoid_: chat (é o painel), histórico, sessão

**Habilidade**:
Um arquivo de instruções guardado no Cofre que ensina o Agente a fazer um tipo de trabalho e diz quais Conexões ele pode usar.
_Avoid_: skill, agente, ferramenta, plugin

**Conexão**:
Um serviço externo que o Agente alcança para ler ou agir fora do Cofre, como a agenda ou o e-mail.
_Avoid_: MCP, integração, conector

### Carreira

**Processo**:
Uma candidatura a uma vaga em uma empresa, do primeiro contato até o desfecho.
_Avoid_: entrevista (é uma Etapa), candidatura, vaga

**Etapa**:
Um passo de um Processo, em ordem (por exemplo triagem, técnica, code review, final, proposta).
_Avoid_: fase, rodada

**Dossiê**:
O material de preparo de um Processo: artigos sobre a empresa, faixa salarial com fonte, perguntas prováveis e anotações.
_Avoid_: pesquisa, ficha

**Desfecho**:
O fim de um Processo: contratado, recusado ou desistência.
_Avoid_: status final, resultado

# Aether

Dashboard de um agente pessoal de IA. No centro, um prisma de arame onde cada nota é uma camada; as camadas ondulam como mar e
a selecionada brilha. À esquerda: calendário, notas importantes e andamento de projetos. À direita: notas e chat. Entre o centro
e a direita, três habilidades em prismas pequenos.

![Tela do Aether](docs/fase1.png)

## Como abrir

Precisa do [Bun](https://bun.sh) e de um cofre de notas (uma pasta com arquivos `.md`, a mesma que o Obsidian abre).

```bash
bun server/server.ts
```

Depois abra http://localhost:8731. O servidor só atende a própria máquina.

- O cofre padrão é `~/Notas`. Para usar outro: `AETHER_COFRE=/caminho/do/cofre bun server/server.ts`.
- Para trocar a porta: `AETHER_PORTA=9000`.
- Precisa de internet na primeira vez: o Three.js e as fontes vêm de CDN.

## O que funciona

- **Notas reais:** o prisma, a lista, as notas importantes e os projetos vêm do cofre. As 30 notas modificadas mais
  recentemente são as camadas; as demais ficam na base. Editar uma nota no Obsidian atualiza a tela sozinho.
- **Nova nota:** cria um arquivo `.md` na raiz do cofre e uma camada no topo do prisma.
- **Prisma:** passar o mouse acende a camada; clicar seleciona.
- **Calendário:** os pontos são os dias em que alguma nota foi modificada; clicar num dia acende as notas dele.
- **Projetos:** toda nota com `tipo: projeto`; o andamento é a proporção de caixas `- [x]` marcadas.
- **Notas importantes:** notas com `prioridade: alta`, `prioridade: média` ou `fixada: true`.

- **Chat com o agente:** o chat fala com o Claude pelo Claude Code instalado na máquina, usando o login da assinatura. O
  agente procura, lê, cria e edita notas no cofre e pesquisa na web. A resposta aparece ao vivo; enquanto ele trabalha, o
  prisma inteiro pulsa e as camadas das notas que ele lê ou cita acendem. Esc interrompe.
- **Conversas:** a conversa de cada dia fica em `Aether/Conversas/` no cofre e o agente lembra dela. "Nova conversa" começa
  outra sem apagar a anterior. O botão ao lado troca o modelo (Sonnet por padrão).

- **Entrevistas** (menu do topo): cada candidatura é um Processo, guardado em `Entrevistas/` no cofre. As Etapas são as
  camadas de um prisma: clicar numa a torna a atual, e dá para pôr data, renomear, reordenar, acrescentar e tirar. O
  Processo fecha com um Desfecho (contratado, recusado ou desistência). As Etapas com data aparecem no calendário da tela
  inicial.
- **Dossiê:** um botão manda o agente pesquisar a empresa na web, cruzar com as suas notas e gravar o preparo no cofre:
  a empresa, artigos e notícias, faixa salarial com fonte, perguntas prováveis para a etapa atual e o que perguntar.

## Limites do agente

O agente só alcança arquivos dentro do cofre e não tem terminal. O chat precisa do [Claude Code](https://claude.com/claude-code)
instalado e com login feito; se houver `ANTHROPIC_API_KEY` no ambiente, o servidor a ignora para não cobrar por token.

## O que ainda não funciona

- As três habilidades são fixas e só acendem as notas com a tag de mesmo nome.
- Clicar numa nota não abre o texto dela; "Ver todas", "Ver todos" e o menu do topo não abrem outras telas.
- Rotinas e propostas: fase 4 do [plano](PLANO.md).

## Pastas

| Pasta | O que tem |
| --- | --- |
| `server/` | O servidor local: `server.ts` (página e API), `cofre.ts` (leitura e escrita das notas), `agente.ts` (o Claude Code) e `carreira.ts` (Processos, Etapas e Dossiês). |
| `app/` | As telas: `index.html` (início) e `entrevistas.html`, `assets/styles.css`, `assets/app.js`, `assets/prism.js` (o prisma em Three.js). `phase1/` mostra o prisma sozinho sobre a imagem de referência. |
| `Assets/` | As duas referências iniciais: o esboço à mão e o diagrama do Pinterest. |
| `design/` | O brief, as 10 propostas de tela (`imagens/`) e as 3 animações (`videos/`). A página foi feita da imagem AET-030 e do vídeo AET-038. |
| `PLANO.md`, `GLOSSARY.md`, `docs/adr/` | O plano de desenvolvimento, o vocabulário do projeto e as decisões tomadas. |
| `docs/` | O plano da página inicial, o registro dos passos, a comparação com a imagem de referência e uma gravação da página. |

As imagens e os vídeos de `design/` foram gerados por IA no canvas NeoStitch.

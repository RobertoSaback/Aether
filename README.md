# Aether

Dashboard de um agente pessoal de IA. No centro, um prisma de arame onde cada nota é uma camada; as camadas ondulam como mar e
a selecionada brilha. À esquerda: calendário, notas importantes e andamento de projetos. À direita: notas e chat. Entre o centro
e a direita, três habilidades em prismas pequenos.

![Tela do Aether](docs/final.png)

## Como abrir

A página usa módulos JavaScript, então precisa de um servidor local (abrir o arquivo direto não funciona):

```bash
cd app
python3 -m http.server 8000
```

Depois abra http://localhost:8000. Precisa de internet na primeira vez: o Three.js e as fontes vêm de CDN.

## O que funciona

- **Prisma central:** 24 camadas, uma por nota. Passar o mouse acende a camada; clicar seleciona.
- **Habilidades:** clicar numa habilidade acende as camadas ligadas a ela.
- **Nova nota:** cria uma linha na lista e uma camada nova no topo do prisma.
- **Calendário:** troca de mês; clicar num dia acende as notas daquela data.
- **Chat:** respostas prontas, sem modelo por trás. Entende "prioridades", "anote: …", "quantas notas", o nome de uma
  habilidade e busca por palavras das notas.

## O que ainda não funciona

- O chat não fala com um agente real.
- Nada é salvo: recarregar a página volta ao estado inicial.
- "Ver todas", "Ver todos" e o menu do topo não abrem outras telas.

## Pastas

| Pasta | O que tem |
| --- | --- |
| `app/` | A página: `index.html`, `assets/styles.css`, `assets/app.js`, `assets/prism.js` (o prisma em Three.js). `phase1/` mostra o prisma sozinho sobre a imagem de referência. |
| `Assets/` | As duas referências iniciais: o esboço à mão e o diagrama do Pinterest. |
| `design/` | O brief, as 10 propostas de tela (`imagens/`) e as 3 animações (`videos/`). A página foi feita da imagem AET-030 e do vídeo AET-038. |
| `PLANO.md`, `GLOSSARY.md`, `docs/adr/` | O plano de desenvolvimento, o vocabulário do projeto e as decisões tomadas. |
| `docs/` | O plano da página inicial, o registro dos passos, a comparação com a imagem de referência e uma gravação da página. |

As imagens e os vídeos de `design/` foram gerados por IA no canvas NeoStitch.

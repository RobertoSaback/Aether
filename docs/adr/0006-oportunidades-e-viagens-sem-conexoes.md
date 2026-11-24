# Oportunidades e Viagens nascem sem Conexões e dizem o que não sabem

Os dois fluxos são desenhados completos, mas construídos primeiro só com a busca na web embutida, porque o usuário decidiu ligar as Conexões depois. Em vez de esconder a diferença, a tela a mostra: Oportunidades avisa que a fonte é a web pública e marca cada dado ausente; Viagens funciona em modo de Referência, com link pronto para o Google Flights e preços sempre acompanhados de fonte e data, nunca apresentados como atuais.

## Considered Options

- Mostrar como atuais os preços que o Agente achar na web: descartado, porque preço de passagem muda a cada hora e uma decisão de compra em cima de um valor antigo é o erro mais caro que este fluxo pode causar.
- Nota numérica de aderência: descartada, porque o Agente não tem como medi-la; três níveis com o motivo escrito são conferíveis.
- Esperar as Conexões para construir as telas: descartado, porque o desenho e a experiência eram a prioridade do usuário.

## Consequences

- Os dois fluxos são só de leitura: o Agente roda sem as ferramentas de escrita, e o servidor grava o resultado.
- O servidor é dono do formato das notas de Busca, Consulta e Rota; o Agente devolve dados e o servidor valida, tira duplicatas e escreve.
- Acompanhar uma Rota de verdade depende de uma fonte de preços (SerpApi) ou do Gmail lendo os alertas do Google Flights; até lá a Rota fica cadastrada como "aguardando fonte".

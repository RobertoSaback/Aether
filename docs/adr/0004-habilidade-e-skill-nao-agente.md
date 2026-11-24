# Habilidade é um arquivo de instruções, não um agente separado

Cada Habilidade é uma skill: um arquivo de texto em `Aether/Habilidades/` no Cofre, carregado pelo único Agente quando o trabalho pede. Descartamos agentes separados por habilidade porque eles não enxergam a conversa em curso, gastam mais cota e não podem ser editados como notas. O formato é texto puro, então pode servir a outra LLM no futuro, mas hoje só o Claude as executa (ADR 0002).

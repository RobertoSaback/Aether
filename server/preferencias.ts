// Preferências: a nota Aether/Preferências.md, com o perfil de trabalho e os padrões de viagem do usuário.
import { join } from 'node:path';
import { COFRE } from './cofre.ts';
import { campos, secao, escreverCampos, lerNota, gravarNota, um } from './fichas.ts';

const ARQUIVO = join(COFRE, 'Aether', 'Preferências.md');
// campo → o que a tela mostra como dica
export const CAMPOS = {
  trabalho: {
    'habilidades': 'React, TypeScript, Node…',
    'senioridade': 'júnior, pleno, sênior…',
    'tipo': 'freelance, emprego ou os dois',
    'valor mínimo por hora': '40',
    'valor mínimo por mês': '12000',
    'moeda': 'USD, BRL…',
    'modalidade': 'remoto, híbrido, presencial',
    'países': 'Brasil, Portugal, qualquer…',
    'idiomas': 'português, inglês…',
    'evitar': 'o que você não quer',
  },
  viagens: {
    'origem': 'GRU, SSA…',
    'passageiros': '1',
    'bagagem': 'só de mão ou despachada',
    'escalas máximas': '0, 1, 2 ou qualquer',
    'moeda': 'BRL',
    'evitar companhias': 'companhias que você não quer',
  },
} as const;
type Secao = keyof typeof CAMPOS;
export type Preferencias = Record<Secao, Record<string, string>>;

export async function preferencias(): Promise<Preferencias> {
  const nota = await lerNota(ARQUIVO);
  const out = { trabalho: {}, viagens: {} } as Preferencias;
  for (const s of Object.keys(CAMPOS) as Secao[]) {
    const lidos = nota ? campos(secao(nota.corpo, s)) : {};
    for (const k of Object.keys(CAMPOS[s])) out[s][k] = lidos[k] || '';
  }
  if (!out.viagens.passageiros) out.viagens.passageiros = '1';
  return out;
}

export async function gravarPreferencias(d: any): Promise<Preferencias> {
  const atual = await preferencias();
  for (const s of Object.keys(CAMPOS) as Secao[]) for (const k of Object.keys(CAMPOS[s])) if (d?.[s] && k in d[s]) atual[s][k] = um(d[s][k]).slice(0, 300);
  await gravarNota(ARQUIVO, `---
tags: [aether]
---

# Preferências

O Aether parte desta nota em toda Busca de oportunidades e em toda Consulta de passagens. Edite aqui ou pelas telas.

## Trabalho

${escreverCampos(atual.trabalho, Object.keys(CAMPOS.trabalho))}

## Viagens

${escreverCampos(atual.viagens, Object.keys(CAMPOS.viagens))}
`);
  return atual;
}
// as preferências preenchidas de uma seção, como texto para o pedido ao Agente
export const emTexto = (p: Record<string, string>) => Object.entries(p).filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`).join('\n') || '- (nada preenchido)';

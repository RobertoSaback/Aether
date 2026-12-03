// The few sentences the server itself shows the user (errors, routine log summaries, default step names), in English and Portuguese.
// Structural text written into notes (headings, card fields) is always English; see docs/VAULT.md.
import { join } from 'node:path';
import { VAULT } from './vault.ts';
import { readDoc, writeDoc, fields } from './cards.ts';

export type Lang = 'en' | 'pt';
const SETTINGS = join(VAULT, 'Aether', 'Settings.md');

export async function language(): Promise<Lang> {
  const doc = await readDoc(SETTINGS);
  return doc && fields(doc.body)['language'] === 'pt' ? 'pt' : 'en';
}
export async function setLanguage(lang: unknown): Promise<Lang> {
  const l: Lang = lang === 'pt' ? 'pt' : 'en';
  await writeDoc(SETTINGS, `---\ntags: [aether]\n---\n\n# Settings\n\n- language: ${l}\n`);
  return l;
}

const TEXT: Record<string, [string, string]> = {
  'error.note_title': ['The note needs a title.', 'A nota precisa de um título.'],
  'error.note_too_many': ['Too many notes already have that title.', 'Já existem notas demais com esse título.'],
  'error.origin': ['Origin not allowed.', 'Origem não permitida.'],
  'error.json': ['Send JSON.', 'Envie JSON.'],
  'error.not_found': ['Not found.', 'Não existe.'],
  'error.failed': ['Something failed.', 'Falhou.'],
  'error.empty_message': ['Empty message.', 'Mensagem vazia.'],
  'error.busy': ['The agent is still busy with the previous request.', 'O agente ainda está ocupado com o pedido anterior.'],
  'error.no_claude': ['Claude Code was not found on this machine.', 'Não achei o Claude Code nesta máquina.'],
  'error.timeout': ['The agent took more than {n} minutes and was stopped.', 'O agente demorou mais de {n} minutos e foi interrompido.'],
  'error.no_reply': ['The agent could not answer.', 'O agente não conseguiu responder.'],
  'error.stopped': ['Reply interrupted.', 'Resposta interrompida.'],
  'error.exit': ['Claude Code stopped without answering (code {code}). {detail}', 'O Claude Code parou sem responder (código {code}). {detail}'],
  'error.login': ['The Claude login expired. Open a terminal, run "claude" and use /login; then try again.', 'O login do Claude expirou. Abra um terminal, rode "claude" e use /login; depois tente de novo.'],
  'error.bad_data': ['The agent did not return the data in the agreed format. Try running it again.', 'O agente não devolveu os dados no formato combinado. Tente rodar de novo.'],
  'error.not_a_list': ['The agent did not return a list.', 'O agente não devolveu uma lista.'],
  'error.process_missing': ['Process not found.', 'Processo não encontrado.'],
  'error.company': ['Give the company name.', 'Diga o nome da empresa.'],
  'error.posting_link': ['Paste the link of a job posting (https://…).', 'Cole o link de uma vaga (https://…).'],
  'error.posting_dup': ['This posting is already on the board: {name}.', 'Esta vaga já está no quadro: {name}.'],
  'error.posting_unreadable': ['The posting could not be read. {why} Add the process by hand, with the link.', 'Não foi possível ler a vaga. {why} Crie o processo à mão, com o link.'],
  'error.company_invalid': ['Invalid company name.', 'Nome de empresa inválido.'],
  'error.steps': ['Invalid steps.', 'Etapas inválidas.'],
  'error.steps_many': ['Too many steps.', 'Etapas demais.'],
  'error.outcome': ['Invalid outcome.', 'Desfecho inválido.'],
  'error.response': ['Write what they answered.', 'Escreva o que responderam.'],
  'error.every': ['Invalid interval.', 'Intervalo inválido.'],
  'error.resume': ['Drop a PDF, a Markdown file or a text file of up to 5 MB.', 'Solte um PDF, um arquivo Markdown ou um arquivo de texto de até 5 MB.'],
  'error.resume_pdf': ['The text of this PDF could not be read (it may be a scan, or pdftotext is not installed). Drop it as a text or Markdown file.', 'Não foi possível ler o texto deste PDF (pode ser uma digitalização, ou o pdftotext não está instalado). Solte como arquivo de texto ou Markdown.'],
  'error.resume_short': ['This file has almost no text to be a résumé.', 'Este arquivo quase não tem texto para ser um currículo.'],
  'error.board': ['That is not the address of a job board Aether can read (Greenhouse, Ashby or Lever).', 'Esse não é o endereço de um quadro de vagas que o Aether lê (Greenhouse, Ashby ou Lever).'],
  'error.board_missing': ['No job board at that address.', 'Não há quadro de vagas nesse endereço.'],
  'error.board_down': ['The job board did not answer.', 'O quadro de vagas não respondeu.'],
  'error.board_unknown': ['I could not find this company\'s job board by its name. Paste the address of its careers page on Greenhouse, Ashby or Lever.', 'Não achei o quadro de vagas dessa empresa pelo nome. Cole o endereço da página de vagas dela no Greenhouse, Ashby ou Lever.'],
  'error.watch_exists': ['You already watch this company.', 'Você já acompanha essa empresa.'],
  'error.watch_missing': ['Watch not found.', 'Empresa acompanhada não encontrada.'],
  'error.watches_full': ['That is the most companies Aether watches.', 'Esse é o máximo de empresas que o Aether acompanha.'],
  'error.opening_missing': ['Opening not found.', 'Vaga não encontrada.'],
  'error.opening_applied': ['This opening already became a process.', 'Essa vaga já virou um processo.'],
  'log.openings_off': ['No company is being watched.', 'Nenhuma empresa está sendo acompanhada.'],
  'log.openings_read': ['{n} board(s) read, {fresh} new opening(s).', '{n} quadro(s) lido(s), {fresh} vaga(s) nova(s).'],
  'log.openings_fit': [' {n} judged: {high} strong, {medium} possible.', ' {n} avaliada(s): {high} forte(s), {medium} possível(is).'],
  'error.query_text': ['Say what to look for.', 'Diga o que procurar.'],
  'error.name': ['Invalid name.', 'Nome inválido.'],
  'error.state': ['Invalid state.', 'Estado inválido.'],
  'error.routine_missing': ['Routine not found.', 'Rotina não encontrada.'],
  'error.time': ['Invalid time.', 'Hora inválida.'],
  'error.routine_running': ['A routine is already running.', 'Já há uma rotina rodando.'],
  'error.proposal_missing': ['Proposal not found.', 'Proposta não encontrada.'],
  'error.proposal_decided': ['This proposal was already decided.', 'Esta proposta já foi decidida.'],
  'error.proposal_target': ['The proposal target is not one of your notes.', 'O alvo da proposta não é uma nota sua.'],
  'error.target_gone': ['The target note no longer exists.', 'A nota-alvo não existe mais.'],
  'error.action': ['Invalid action.', 'Ação inválida.'],
  'error.skill_missing': ['Skill not found.', 'Habilidade não encontrada.'],
  'error.skill_name': ['Give the skill a name.', 'Dê um nome à habilidade.'],
  'error.skill_exists': ['A skill with that name already exists.', 'Já existe uma habilidade com esse nome.'],
  'error.learn_source': ['Paste the link of a job posting or name a topic.', 'Cole o link de uma vaga ou diga um tópico.'],
  'error.learn_title': ['Give it a name.', 'Dê um nome.'],
  'error.video_skill': ['The "video-lesson" skill is not installed in {path}.', 'A skill "video-lesson" não está instalada em {path}.'],
  'error.video_setup': ['The video skill is installed but not set up on this machine. Run once: {cmd}', 'A skill de vídeo está instalada mas não foi configurada nesta máquina. Rode uma vez: {cmd}'],
  'error.video_step': ['The video stopped at {step}. {why}', 'O vídeo parou em {step}. {why}'],
  'error.video_review': ['The scene still failed its checks after {n} rounds of correction. {why} Make the video again to continue from here.', 'A cena ainda falhou nas verificações depois de {n} rodadas de correção. {why} Peça o vídeo de novo para continuar daqui.'],
  'error.video_missing': ['This card has no video yet.', 'Este card ainda não tem vídeo.'],
  'error.track_missing': ['Track not found.', 'Trilha não encontrada.'],
  'error.section_missing': ['That section is no longer there. The track was refreshed; try again.', 'Essa seção não está mais lá. A trilha foi atualizada; tente de novo.'],
  'error.card_missing': ['That card is no longer there. The track was refreshed; try again.', 'Esse card não está mais lá. A trilha foi atualizada; tente de novo.'],
  'error.judging': ['An answer is already being judged. Wait for its score.', 'Uma resposta já está sendo avaliada. Espere a nota dela.'],
  'error.recall_nothing': ['No card is waiting for questions. Tick a card as learned, or turn on "recall the whole track".', 'Nenhum card espera perguntas. Marque um card como aprendido, ou ligue "relembrar a trilha inteira".'],
  'error.recall_none': ['The agent wrote no question that could be kept. Try again.', 'O agente não escreveu nenhuma pergunta que pudesse ser guardada. Tente de novo.'],
  'error.question_missing': ['That question is no longer there.', 'Essa pergunta não está mais lá.'],
  'error.question_reported': ['This question waits for its model answer to be fixed.', 'Esta pergunta espera a correção da resposta modelo.'],
  'error.empty_answer': ['Write or say your answer first.', 'Escreva ou fale sua resposta antes.'],
  'error.contested': ['This answer was already judged again.', 'Esta resposta já foi reavaliada.'],
  'error.contest_reason': ['Say why the score is wrong.', 'Diga por que a nota está errada.'],
  'error.model_short': ['The model answer is too short.', 'A resposta modelo está curta demais.'],
  'error.correction_early': ['Answer the question first: a correction is about your answer.', 'Responda a pergunta primeiro: a correção é sobre a sua resposta.'],
  'error.correction_nofile': ['The agent finished without writing the correction. Ask for it again.', 'O agente terminou sem escrever a correção. Peça de novo.'],
  'error.correction_missing': ['That correction is not there.', 'Essa correção não está lá.'],
  'error.voice_off': ['Speaking an answer needs the video-lesson skill set up on this machine (it brings the speech model).', 'Responder falando precisa do skill video-lesson instalado nesta máquina (ele traz o modelo de fala).'],
  'error.voice_busy': ['Another answer is being turned into text. Wait a moment.', 'Outra resposta está sendo transcrita. Espere um pouco.'],
  'error.voice_empty': ['Nothing was heard. Check the microphone and speak again.', 'Nada foi ouvido. Confira o microfone e fale de novo.'],
  'error.voice_big': ['The recording is too long. Keep an answer to a few minutes.', 'A gravação está longa demais. Mantenha a resposta em poucos minutos.'],
  'error.voice_type': ['This browser recorded in a format that cannot be read.', 'Este navegador gravou num formato que não dá para ler.'],
  'error.voice_failed': ['The recording could not be turned into text. Try again, or type the answer.', 'Não foi possível transcrever a gravação. Tente de novo, ou digite a resposta.'],
  'error.sections_many': ['A track holds up to {n} sections.', 'Uma trilha comporta até {n} seções.'],
  'error.cards_many': ['A track holds up to {n} cards.', 'Uma trilha comporta até {n} cards.'],
  'error.learn_unreadable': ['The agent could not read the material: {why} Paste the text of the posting instead of the link.', 'O agente não conseguiu ler o material: {why} Cole o texto da vaga no lugar do link.'],
  'error.learn_empty': ['This track has no cards yet: break something down first.', 'Esta trilha ainda não tem cards: faça um breakdown primeiro.'],
  'error.path_loop': ['That would make a loop: a card cannot come before a card that has to be learned before it.', 'Isso faria um ciclo: um card não pode vir antes de outro que precisa ser aprendido antes dele.'],
  'error.learn_nothing': ['The agent found nothing new to study in that material.', 'O agente não achou nada novo para estudar nesse material.'],
  'error.lesson_skill': ['The "lesson" skill is not installed at {path}.', 'A skill "lesson" não está instalada em {path}.'],
  'error.lesson_missing': ['This card has no lesson yet.', 'Este card ainda não tem aula.'],
  'error.cover_skill': ['The "anatomy" skill is not installed at {path}.', 'A skill "anatomy" não está instalada em {path}.'],
  'error.cover_missing': ['This card has no cover yet.', 'Este card ainda não tem capa.'],
  'error.empty_brief': ['The agent returned an empty brief.', 'O agente devolveu um resumo vazio.'],
  'error.task_moved': ['That task is no longer where it was. The list was refreshed; try again.', 'Essa tarefa não está mais onde estava. A lista foi atualizada; tente de novo.'],
  'error.note_changed': ['That note changed while Aether was writing to it, so nothing was written. Try again.', 'Essa nota mudou enquanto o Aether escrevia nela, então nada foi gravado. Tente de novo.'],
  'error.task_text': ['Write what the task is.', 'Escreva qual é a tarefa.'],
  'error.day': ['Invalid day.', 'Dia inválido.'],
  'error.past_day': ['Past days are read only.', 'Dias passados são só para leitura.'],
  'error.block_missing': ['Block not found.', 'Bloco não encontrado.'],
  'error.goal_name': ['Give the goal a name.', 'Dê um nome à meta.'],
  'error.goals_full': ['A week holds up to {n} goals.', 'Uma semana comporta até {n} metas.'],
  'error.weather': ['Could not get the weather.', 'Não consegui obter o clima.'],
  'error.city': ['City not found: {city}.', 'Cidade não encontrada: {city}.'],
  'error.plan_nothing': ['There is no open task to plan for this day.', 'Não há tarefa aberta para planejar neste dia.'],
  'error.plan_late': ['The day is over: there is no room left to plan.', 'O dia acabou: não sobrou espaço para planejar.'],
  'error.plan_missing': ['That item is no longer in the plan.', 'Esse item não está mais no plano.'],
  'log.plan': [' Plan of the day drafted: {n} item(s).', ' Plano do dia rascunhado: {n} item(ns).'],
  'skill.template': ['Write here, in direct sentences, how the agent should do this kind of work: where to start, what to check, in what format to deliver and what never to do.', 'Escreva aqui, em frases diretas, como o agente deve fazer este tipo de trabalho: por onde começar, o que conferir, em que formato entregar e o que nunca fazer.'],
  'log.failures': [' Failures: {list}', ' Falhas: {list}'],
  'log.retry': ['Trying again at {time}.', 'Nova tentativa às {time}.'],
  'log.busy_mid': ['The agent became busy in the middle of the run.', 'O agente ficou ocupado no meio da execução.'],
  'log.no_steps': ['No step scheduled for the next {n} days.', 'Nenhuma etapa marcada para os próximos {n} dias.'],
  'log.dossier': ['Dossier updated: {list}.', 'Dossiê atualizado: {list}.'],
  'log.research': ['Researched: {list}.', 'Pesquisadas: {list}.'],
  'log.research_off': ['No company has a tag.', 'Nenhuma empresa tem tag.'],
  'log.research_rested': ['No tagged company is due yet.', 'Nenhuma empresa com tag está na vez ainda.'],
  'error.tag': ['That tag does not exist.', 'Essa tag não existe.'],
  'error.tag_times': ['Give how often: 1 to 7 times a week or a month.', 'Informe a frequência: de 1 a 7 vezes por semana ou por mês.'],
  'error.research': ['The agent did not answer with the research document. Try again.', 'O agente não respondeu com o documento da pesquisa. Tente de novo.'],
  'log.brief': ['Brief written.', 'Resumo escrito.'],
  'log.calendar': ['{n} event(s) copied from Google Calendar.', '{n} evento(s) copiado(s) do Google Calendar.'],
  'log.calendar_off': ['Google Calendar is not in use.', 'O Google Calendar não está em uso.'],
  'log.brief_proposals': ['Brief written, with {n} proposal(s).', 'Resumo escrito, com {n} proposta(s).'],
  'brief.title': ['Morning brief', 'Resumo da manhã'],
  'brief.proposals': ['I left {n} proposal(s) for you to accept or reject.', 'Deixei {n} proposta(s) para você aceitar ou recusar.'],
  'chat.no_reply': ['_(no reply)_', '_(sem resposta)_'],
  'chat.error': ['_Error: {text}_', '_Erro: {text}_'],
};
// Translates a key; unknown keys come back as they are (so a plain message can pass through).
export function t(lang: Lang, key: string, vars: Record<string, unknown> = {}): string {
  const pair = TEXT[key];
  const s = pair ? pair[lang === 'pt' ? 1 : 0] : key;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

// An error whose message is a key of TEXT; the server translates it on the way out.
export class Fail extends Error {
  constructor(public key: string, public vars: Record<string, unknown> = {}) { super(key); }
}
export const say = (lang: Lang, e: any) => (e instanceof Fail ? t(lang, e.key, e.vars) : t(lang, e?.message || 'error.failed'));   // a plain Error whose message is a key (files.ts) is translated too

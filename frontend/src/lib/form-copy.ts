// The form check's own words, in Portuguese and English.
// shortcut: this screen exists in DAYGYM only, so its text is a small table here instead of ~100 new
// keys in every locale pack. Any other language reads English. Move it to t() if it goes upstream.
import { getLang } from './i18n.js'
import type { ExerciseId, LossId, MissReason, Warning } from './form-analysis.ts'
import type { PoseErrorCode } from './pose-video.ts'

type View = 'side' | 'back' | 'front'
export interface FormCopy {
  title: string; sub: string; toolRow: string; tabNew: string; tabHistory: string
  pick: string; names: Record<ExerciseId, string>
  film: string; views: Record<View, string>; guide: string[]
  height: string; heightHint: string; heightBad: string
  drop: string; dropHint: string; change: string; notVideo: string
  analyse: string; cancel: string; private: string; firstUse: (mb: string) => string
  steps: { download: string; start: string; video: string }
  errors: Record<PoseErrorCode, string>
  hidden: (pct: number) => string; still: (deg: number) => string; noReps: string; retry: string
  average: string; outOf: string; counted: (n: number) => string; notCounted: (n: number) => string
  mainFix: string; clean: string; noScore: string; advice: Record<LossId, string>
  replay: string; play: string; pause: string; speed: string; position: string
  curve: string; curveHint: string; curveAlt: (reps: number, misses: number) => string; startPos: string; farEnd: string
  table: string; rep: string; up: string; hold: string; down: string; score: string
  lost: (what: string, pts: number) => string; lostNothing: string; losses: Record<LossId, string>
  amplitude: (deg: number, cm: number | null) => string; notMeasured: (what: string) => string
  misses: string; miss: Record<MissReason, (peak: number, low: number) => string>
  warnings: Record<Warning, string>
  trust: string; checks: string[]
  footer: string; notSaved: string; saved: string
  historyEmpty: string; csv: string; clear: string; clearAsk: string; clearText: string; keep: string; historyNote: string; reps: (n: number) => string
}

const pt: FormCopy = {
  title: 'Análise por vídeo', sub: 'Conta as repetições, mede os tempos e mostra onde melhorar.',
  toolRow: 'Filme uma série e veja repetições, tempos e nota.', tabNew: 'Analisar', tabHistory: 'Histórico',
  pick: 'Exercício',
  names: { squat: 'Agachamento', deadlift: 'Levantamento terra', bench: 'Supino', press: 'Desenvolvimento', pushup: 'Flexão', curl: 'Rosca direta', row: 'Remada', pullup: 'Barra fixa', lateral: 'Elevação lateral' },
  film: 'Como filmar',
  views: { side: 'Filme de lado.', back: 'Filme de costas.', front: 'Filme de frente.' },
  guide: [
    'Celular parado, na altura do quadril, em pé ou deitado.',
    'Corpo inteiro no quadro, da cabeça aos pés, do começo ao fim.',
    'Só você na imagem. Alguém passando pode confundir a marcação.',
    'Boa luz e roupa que contraste com o fundo.',
    'De 3 a 8 repetições, em até 60 segundos.',
    'Comece e termine com um segundo parado na posição inicial.',
  ],
  height: 'Sua altura (cm)', heightHint: 'Serve para estimar os centímetros. Sem ela, você vê ângulos e tempos.', heightBad: 'Digite uma altura entre 100 e 250 cm.',
  drop: 'Escolher vídeo', dropHint: 'Toque para escolher ou solte o arquivo aqui. Até 60 segundos.', change: 'Trocar vídeo', notVideo: 'Esse arquivo não é um vídeo.',
  analyse: 'Analisar', cancel: 'Cancelar', private: 'O vídeo não sai do seu aparelho.',
  firstUse: mb => `Na primeira vez, o app baixa cerca de ${mb} MB (o modelo que encontra o corpo). Depois funciona sem internet.`,
  steps: { download: 'Baixando o modelo', start: 'Preparando o modelo', video: 'Lendo o vídeo' },
  errors: {
    insecure: 'Esta página foi aberta sem HTTPS, e o navegador não permite a análise assim. Use o app ou um endereço com HTTPS.',
    download: 'Não deu para baixar o modelo. Confira a internet e tente de novo. Se você usa o app no seu próprio servidor, a política de segurança dele também pode estar bloqueando.',
    hash: 'O arquivo baixado não é o esperado, então ele não foi usado. Tente de novo mais tarde.',
    start: 'O modelo não abriu neste aparelho. Atualize o navegador ou o Android System WebView e tente de novo.',
    video: 'Não deu para ler este vídeo. Tente gravar em MP4 (H.264).',
    long: 'O vídeo passa de 60 segundos. Corte um trecho menor.',
  },
  hidden: pct => `As articulações deste exercício só apareceram em ${pct}% do vídeo. São precisos 80%, então não dei nota. Filme de novo com o corpo inteiro no quadro e mais luz.`,
  still: deg => `Nenhuma repetição encontrada. O ângulo principal mudou só ${deg}° no vídeo todo, e são precisos 35°. Confira o exercício escolhido e o ângulo da câmera.`,
  noReps: 'Houve movimento, mas nenhuma repetição completa. Veja abaixo o motivo de cada uma.',
  retry: 'Analisar outro vídeo',
  average: 'Nota média', outOf: 'de 100',
  counted: n => (n === 1 ? '1 repetição contada' : `${n} repetições contadas`), notCounted: n => (n === 1 ? '1 ficou de fora' : `${n} ficaram de fora`),
  mainFix: 'O que corrigir primeiro', clean: 'Série limpa. Mantenha esse ritmo.', noScore: 'As articulações ficaram escondidas em boa parte das repetições, então não dei nota.',
  advice: {
    amplitude: 'Faça todas as repetições com o mesmo tamanho. Algumas ficaram mais curtas que a sua maior.',
    descent: 'Desça mais devagar. Controle o peso em vez de deixar cair.',
    leanVsSet: 'Incline o tronco do mesmo jeito em todas as repetições. A inclinação mudou de uma para outra.',
    forearm: 'Deixe o antebraço na vertical embaixo, com a mão em cima do cotovelo.',
    hipLift: 'Mantenha o quadril apoiado no banco enquanto empurra.',
    torsoSwing: 'Mantenha o tronco parado. Ele está ajudando a levantar o peso.',
    lockout: 'Termine com as mãos em cima dos ombros, não à frente nem atrás.',
    bodyLine: 'Mantenha ombro, quadril e joelho em linha reta.',
    bodyLineChange: 'Suba e desça com o corpo em bloco. O quadril se mexeu separado do resto.',
    elbowDrift: 'Mantenha o cotovelo perto do corpo. Ele está indo para a frente ou para trás.',
    bodySway: 'Evite balançar o corpo na barra.',
    sides: 'Suba os dois lados juntos. Um braço está atrasado em relação ao outro.',
    elbowBend: 'Mantenha os cotovelos quase retos e sem mudar durante o movimento.',
  },
  replay: 'Vídeo com a marcação', play: 'Tocar', pause: 'Pausar', speed: 'Velocidade', position: 'Posição no vídeo',
  curve: 'Curva do movimento', curveHint: 'Toque na curva para ir até aquele ponto do vídeo. Uma repetição conta quando passa da linha de cima e volta abaixo da linha de baixo.',
  curveAlt: (r, m) => `Curva do movimento com ${r} repetições contadas e ${m} fora da conta`, startPos: 'Início', farEnd: 'Fim',
  table: 'Repetição por repetição', rep: 'Rep.', up: 'Subida', hold: 'Pausa', down: 'Descida', score: 'Nota',
  lost: (what, pts) => `${what} (−${pts})`, lostNothing: 'Sem perda relevante',
  losses: {
    amplitude: 'amplitude', descent: 'descida rápida', leanVsSet: 'inclinação diferente das outras', forearm: 'antebraço inclinado', hipLift: 'quadril saiu do banco',
    torsoSwing: 'tronco balançou', lockout: 'mãos fora da linha dos ombros', bodyLine: 'corpo fora da linha', bodyLineChange: 'quadril se mexeu', elbowDrift: 'cotovelo saiu do lugar',
    bodySway: 'corpo balançou', sides: 'lados desiguais', elbowBend: 'cotovelo dobrou',
  },
  amplitude: (deg, cm) => `Amplitude ${deg}°` + (cm == null ? '' : `, cerca de ${cm} cm`), notMeasured: what => `Não medido: ${what}`,
  misses: 'O que não entrou na conta',
  miss: {
    short: peak => `Chegou a ${peak}% do caminho. Precisa passar de 70%.`,
    noReturn: (_, low) => `Recomeçou antes de voltar ao início. Voltou só até ${low}%, e precisa ficar abaixo de 30%.`,
    cutStart: () => 'O vídeo começou no meio do movimento.',
    cutEnd: () => 'O vídeo terminou antes de voltar ao início.',
  },
  warnings: {
    jumps: 'Os pontos pularam no vídeo. Confira em câmera lenta antes de confiar: pode ser luz, ângulo ou outra pessoa na imagem.',
    noScale: 'As pernas não apareceram o bastante, então não há medida em centímetros.',
    noHeight: 'Sem a sua altura, não há medida em centímetros.',
    unmeasured: 'Parte da postura não pôde ser medida. A nota dessas repetições usa só o que foi medido.',
    hiddenRep: 'Em alguma repetição as articulações ficaram escondidas. Ela foi contada, mas ficou sem nota.',
  },
  trust: 'Confira antes de confiar',
  checks: [
    'Veja o vídeo em câmera lenta. A marcação precisa grudar em você. Se os pontos pulam, o problema é o vídeo.',
    'Compare a contagem com a sua.',
    'Cronometre uma descida. Diferença de 0,1 a 0,2 segundo é normal.',
  ],
  footer: 'Medidas aproximadas. Não é orientação de saúde e não substitui um profissional de educação física.',
  notSaved: 'Não deu para guardar no histórico deste aparelho.', saved: 'Guardado no histórico deste aparelho, sem o vídeo.',
  historyEmpty: 'Nenhuma análise deste exercício ainda.', csv: 'Baixar CSV', clear: 'Apagar tudo', clearAsk: 'Apagar todo o histórico?',
  clearText: 'As análises de todos os exercícios serão apagadas deste aparelho. Não dá para desfazer.', keep: 'Manter',
  historyNote: 'O histórico fica só neste aparelho e não entra no backup. O CSV traz todos os exercícios.', reps: n => (n === 1 ? '1 repetição' : `${n} repetições`),
}

const en: FormCopy = {
  title: 'Video form check', sub: 'Counts your reps, times them and shows what to improve.',
  toolRow: 'Film a set and see reps, times and a score.', tabNew: 'Analyse', tabHistory: 'History',
  pick: 'Exercise',
  names: { squat: 'Squat', deadlift: 'Deadlift', bench: 'Bench press', press: 'Overhead press', pushup: 'Push-up', curl: 'Biceps curl', row: 'Row', pullup: 'Pull-up', lateral: 'Lateral raise' },
  film: 'How to film',
  views: { side: 'Film from the side.', back: 'Film from behind.', front: 'Film from the front.' },
  guide: [
    'Phone still, at hip height, upright or sideways.',
    'Whole body in the frame, head to feet, from start to finish.',
    'Only you in the picture. Someone walking past can confuse the tracking.',
    'Good light, and clothes that stand out from the background.',
    '3 to 8 reps, in 60 seconds or less.',
    'Start and finish with one second still in the starting position.',
  ],
  height: 'Your height (cm)', heightHint: 'Used to estimate centimetres. Without it you still get angles and times.', heightBad: 'Enter a height between 100 and 250 cm.',
  drop: 'Choose a video', dropHint: 'Tap to choose, or drop the file here. Up to 60 seconds.', change: 'Change video', notVideo: 'That file is not a video.',
  analyse: 'Analyse', cancel: 'Cancel', private: 'The video never leaves your device.',
  firstUse: mb => `The first time, the app downloads about ${mb} MB (the model that finds the body). After that it works offline.`,
  steps: { download: 'Downloading the model', start: 'Preparing the model', video: 'Reading the video' },
  errors: {
    insecure: 'This page was opened without HTTPS, and the browser does not allow the analysis that way. Use the app or an HTTPS address.',
    download: 'The model could not be downloaded. Check your connection and try again. On your own server, its security policy may also be blocking it.',
    hash: 'The downloaded file is not the expected one, so it was not used. Try again later.',
    start: 'The model did not open on this device. Update the browser or Android System WebView and try again.',
    video: 'This video could not be read. Try recording in MP4 (H.264).',
    long: 'The video is longer than 60 seconds. Trim it first.',
  },
  hidden: pct => `The joints for this exercise were visible in only ${pct}% of the video. It takes 80%, so there is no score. Film again with your whole body in the frame and more light.`,
  still: deg => `No rep found. The main angle changed by only ${deg}° in the whole video, and it takes 35°. Check the exercise you picked and the camera angle.`,
  noReps: 'There was movement, but no complete rep. See the reason for each one below.',
  retry: 'Analyse another video',
  average: 'Average score', outOf: 'out of 100',
  counted: n => (n === 1 ? '1 rep counted' : `${n} reps counted`), notCounted: n => `${n} left out`,
  mainFix: 'What to fix first', clean: 'Clean set. Keep that pace.', noScore: 'The joints were hidden for much of the reps, so there is no score.',
  advice: {
    amplitude: 'Make every rep the same size. Some were shorter than your biggest one.',
    descent: 'Lower more slowly. Control the weight instead of letting it drop.',
    leanVsSet: 'Lean the same way on every rep. Your lean changed from one to the next.',
    forearm: 'Keep your forearm upright at the bottom, with the hand over the elbow.',
    hipLift: 'Keep your hips on the bench while you press.',
    torsoSwing: 'Keep your torso still. It is helping to lift the weight.',
    lockout: 'Finish with your hands over your shoulders, not in front or behind.',
    bodyLine: 'Keep shoulder, hip and knee in a straight line.',
    bodyLineChange: 'Move your body as one block. Your hips moved on their own.',
    elbowDrift: 'Keep your elbow close to your body. It is moving forwards or back.',
    bodySway: 'Avoid swinging on the bar.',
    sides: 'Raise both sides together. One arm is behind the other.',
    elbowBend: 'Keep your elbows almost straight, without changing during the movement.',
  },
  replay: 'Video with tracking', play: 'Play', pause: 'Pause', speed: 'Speed', position: 'Position in the video',
  curve: 'Movement curve', curveHint: 'Tap the curve to jump to that point in the video. A rep counts when it passes the upper line and comes back under the lower one.',
  curveAlt: (r, m) => `Movement curve with ${r} reps counted and ${m} left out`, startPos: 'Start', farEnd: 'End',
  table: 'Rep by rep', rep: 'Rep', up: 'Up', hold: 'Pause', down: 'Down', score: 'Score',
  lost: (what, pts) => `${what} (−${pts})`, lostNothing: 'Nothing worth noting lost',
  losses: {
    amplitude: 'range', descent: 'fast descent', leanVsSet: 'lean unlike the others', forearm: 'forearm tilted', hipLift: 'hips left the bench',
    torsoSwing: 'torso swung', lockout: 'hands not over the shoulders', bodyLine: 'body out of line', bodyLineChange: 'hips moved', elbowDrift: 'elbow drifted',
    bodySway: 'body swung', sides: 'uneven sides', elbowBend: 'elbow bent',
  },
  amplitude: (deg, cm) => `Range ${deg}°` + (cm == null ? '' : `, about ${cm} cm`), notMeasured: what => `Not measured: ${what}`,
  misses: 'What was not counted',
  miss: {
    short: peak => `Got ${peak}% of the way. It has to pass 70%.`,
    noReturn: (_, low) => `Started again before returning. It only came back to ${low}%, and has to get under 30%.`,
    cutStart: () => 'The video started in the middle of the movement.',
    cutEnd: () => 'The video ended before the return to the start.',
  },
  warnings: {
    jumps: 'The points jumped in the video. Watch it in slow motion before you trust this: it can be the light, the angle or someone else in the picture.',
    noScale: 'Your legs were not visible enough, so there are no centimetres.',
    noHeight: 'Without your height there are no centimetres.',
    unmeasured: 'Part of the posture could not be measured. The score of those reps uses only what was measured.',
    hiddenRep: 'In at least one rep the joints were hidden. It was counted but has no score.',
  },
  trust: 'Check before you trust it',
  checks: [
    'Watch the video in slow motion. The tracking has to stick to you. If the points jump, the video is the problem.',
    'Compare the count with your own.',
    'Time one descent yourself. A difference of 0.1 to 0.2 seconds is normal.',
  ],
  footer: 'Approximate measurements. This is not health advice and does not replace a qualified trainer.',
  notSaved: 'Could not be kept in the history on this device.', saved: 'Kept in the history on this device, without the video.',
  historyEmpty: 'No analysis of this exercise yet.', csv: 'Download CSV', clear: 'Clear all', clearAsk: 'Clear the whole history?',
  clearText: 'The analyses of every exercise will be removed from this device. This cannot be undone.', keep: 'Keep',
  historyNote: 'The history stays on this device only and is not in the backup. The CSV holds every exercise.', reps: n => (n === 1 ? '1 rep' : `${n} reps`),
}

export const formCopy = (lang: string = getLang()): FormCopy => (lang.toLowerCase().startsWith('pt') ? pt : en)

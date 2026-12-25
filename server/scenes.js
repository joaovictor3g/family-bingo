// Every situation dev mode can stage. Read by the dev server (`stage`) and by the dev page (the rest).
//
// stage: how the table looks before the lever is pulled
//   pattern  'line' (default) or 'full'
//   fill     called numbers that help nobody
//   focus    who it is about, in table order: `cells` already covered, `last` the cell the next ball covers,
//            `left` how many are missing after that ball, `streak` how many balls in a row were theirs
//   late     how many of the winners call bingo only after the tie-break has begun
//   names    other names for the first players; crowd: how many sit at the table; asleep: whose phone is locked
// steps: what happens next, played through the real game
// hold: extra time to watch it when all are played in a row, in milliseconds

const ROW = [5, 6, 7, 8, 9]
const COLUMN = [1, 6, 11, 16, 21]
const FALLING = [0, 6, 18, 24] // the free centre is in both diagonals
const RISING = [4, 8, 16, 20]
const FULL = [...Array(25).keys()].filter((i) => i !== 12)
const SCATTERED = [1, 5, 13, 22, 9, 16] // never more than two in one line

// The last cell of the line is the one still missing, or the one the ball covers.
const verge = (line, more) => ({ cells: line.slice(0, -2), last: line.at(-2), left: 1, ...more })
const win = (line, more) => ({ cells: line.slice(0, -1), last: line.at(-1), left: 0, ...more })
const streak = (n) => ({ cells: SCATTERED.slice(0, n - 1), last: SCATTERED[n - 1], streak: n })

export const GROUPS = {
  start: ['Começo', 'Start'],
  streak: ['Seguidos', 'In a row'],
  verge: ['Falta 1', 'One to go'],
  win: ['Bingo', 'Bingo'],
  tie: ['Empate', 'Tie'],
  phone: ['Celular', 'Phone'],
  trouble: ['Problemas', 'Trouble'],
}

const pull = ['pull']
const claim = ['pull', 'claim']
const duel = ['pull', 'claim', 'untie', 'duel']
const LAST_COLUMN = [4, 9, 14, 19, 24]
const LAST_ROW = [20, 21, 22, 23, 24]

export const SCENES = [
  { id: 'lobby-empty', group: 'start', name: ['Sala vazia', 'Empty room'], stage: { crowd: 0 } },
  { id: 'lobby', group: 'start', name: ['Sala com 5 pessoas', 'Room with 5 people'], stage: {} },
  { id: 'lobby-60', group: 'start', name: ['Sala lotada, 60 pessoas', 'Packed room, 60 people'], stage: { crowd: 60 } },
  { id: 'first-line', group: 'start', name: ['Primeira bola, valendo linha', 'First ball, playing for a line'], stage: {}, steps: pull },
  { id: 'first-full', group: 'start', name: ['Primeira bola, cartela cheia', 'First ball, full card'], stage: { pattern: 'full' }, steps: pull },
  { id: 'plain', group: 'start', name: ['Bola comum', 'Ordinary ball'], stage: { fill: 12 }, steps: pull },
  { id: 'last-ball', group: 'start', name: ['Última das 75 bolas', 'Last of the 75 balls'], stage: { pattern: 'full', all: true }, steps: pull },

  ...[2, 3, 4, 5, 6].map((n) => ({ id: `streak-${n}`, group: 'streak', name: [`${n} seguidos`, `${n} in a row`], stage: { fill: 4, focus: [streak(n)] }, steps: pull })),
  { id: 'streak-two', group: 'streak', name: ['3 seguidos, duas pessoas', '3 in a row, two people'], stage: { fill: 4, focus: [streak(3), { ...streak(3), twin: true }] }, steps: pull },
  { id: 'streak-verge', group: 'streak', name: ['3 seguidos e falta 1', '3 in a row and one to go'], stage: { fill: 4, focus: [verge(FALLING, { streak: 3 })] }, steps: pull, hold: 2500 },

  { id: 'verge-row', group: 'verge', name: ['Horizontal', 'Row'], stage: { fill: 6, focus: [verge(ROW)] }, steps: pull },
  { id: 'verge-column', group: 'verge', name: ['Vertical', 'Column'], stage: { fill: 6, focus: [verge(COLUMN)] }, steps: pull },
  { id: 'verge-falling', group: 'verge', name: ['Diagonal ↘', 'Diagonal ↘'], stage: { fill: 6, focus: [verge(FALLING)] }, steps: pull },
  { id: 'verge-rising', group: 'verge', name: ['Diagonal ↗', 'Diagonal ↗'], stage: { fill: 6, focus: [verge(RISING)] }, steps: pull },
  { id: 'verge-full', group: 'verge', name: ['Cartela cheia', 'Full card'], stage: { pattern: 'full', fill: 6, focus: [verge(FULL)] }, steps: pull },
  { id: 'verge-three', group: 'verge', name: ['Três pessoas juntas', 'Three people at once'], stage: { fill: 4, focus: [verge(FALLING), verge([5, 6, 9, 8, 7]), verge([3, 8, 13, 18, 23])] }, steps: pull },
  { id: 'verge-second', group: 'verge', name: ['Mais uma pessoa chega', 'Someone else gets there'], stage: { fill: 6, focus: [{ cells: [0, 6, 18], left: 1 }, verge(ROW)] }, steps: pull },
  { id: 'verge-long', group: 'verge', name: ['Nome comprido', 'Long name'], stage: { fill: 6, focus: [verge(FALLING)], names: ['Maria Eduarda Lima'] }, steps: pull },

  { id: 'win-row', group: 'win', name: ['Horizontal', 'Row'], stage: { fill: 8, focus: [win(ROW)] }, steps: claim },
  { id: 'win-column', group: 'win', name: ['Vertical', 'Column'], stage: { fill: 8, focus: [win(COLUMN)] }, steps: claim },
  { id: 'win-falling', group: 'win', name: ['Diagonal ↘', 'Diagonal ↘'], stage: { fill: 8, focus: [win(FALLING)] }, steps: claim },
  { id: 'win-rising', group: 'win', name: ['Diagonal ↗', 'Diagonal ↗'], stage: { fill: 8, focus: [win(RISING)] }, steps: claim },
  { id: 'win-full', group: 'win', name: ['Cartela cheia', 'Full card'], stage: { pattern: 'full', fill: 6, focus: [win(FULL)] }, steps: claim },
  { id: 'win-long', group: 'win', name: ['Nome comprido', 'Long name'], stage: { fill: 8, focus: [win(FALLING)], names: ['Maria Eduarda Lima'] }, steps: claim },
  { id: 'win-streak', group: 'win', name: ['4 seguidos e bingo', '4 in a row and bingo'], stage: { fill: 6, focus: [win(FALLING, { streak: 4 })] }, steps: claim },
  { id: 'win-on', group: 'win', name: ['Linha, e segue para a cheia', 'Line, then on to the full card'], stage: { fill: 8, focus: [win(ROW)] }, steps: ['pull', 'claim', 'playOn', 'pull'] },
  { id: 'win-new', group: 'win', name: ['Bingo e nova rodada', 'Bingo, then a new round'], stage: { pattern: 'full', fill: 6, focus: [win(FULL)] }, steps: ['pull', 'claim', 'newRound', 'pull'] },

  { id: 'win-two', group: 'tie', name: ['2 pessoas, até o botão', '2 people, up to the button'], stage: { fill: 6, focus: [win(FALLING), win(LAST_COLUMN)] }, steps: claim },
  { id: 'win-four', group: 'tie', name: ['4 pessoas, até o botão', '4 people, up to the button'], stage: { fill: 4, focus: [win(FALLING), win(LAST_COLUMN), win(LAST_ROW), win(FALLING)] }, steps: claim },
  { id: 'duel-row', group: 'tie', name: ['Horizontal', 'Row'], stage: { fill: 6, focus: [win(LAST_ROW), win(LAST_ROW)] }, steps: duel },
  { id: 'duel-column', group: 'tie', name: ['Vertical', 'Column'], stage: { fill: 6, focus: [win(LAST_COLUMN), win(LAST_COLUMN)] }, steps: duel },
  { id: 'duel-diagonal', group: 'tie', name: ['Diagonal', 'Diagonal'], stage: { fill: 6, focus: [win(FALLING), win(FALLING)] }, steps: duel },
  { id: 'duel-full', group: 'tie', name: ['Cartela cheia', 'Full card'], stage: { pattern: 'full', fill: 2, focus: [win(FULL), win(FULL)] }, steps: duel },
  { id: 'duel-four', group: 'tie', name: ['Desempate de 4', 'Tie-break of 4'], stage: { fill: 4, focus: [win(FALLING), win(LAST_COLUMN), win(LAST_ROW), win(FALLING)] }, steps: duel },
  { id: 'duel-late', group: 'tie', name: ['Bia chega atrasada', 'Bia is late'], stage: { fill: 4, focus: [win(FALLING), win(LAST_COLUMN), win(LAST_ROW)], late: 1 }, steps: duel },
  { id: 'duel-on', group: 'tie', name: ['Desempata e segue para a cheia', 'Tie-break, then the full card'], stage: { fill: 6, focus: [win(FALLING), win(LAST_COLUMN)] }, steps: [...duel, 'playOn', 'pull'] },

  { id: 'hand', group: 'phone', name: ['Marcar na mão e gritar bingo', 'Mark by hand and call bingo'], stage: { fill: 8, focus: [win(FALLING)], byHand: true }, steps: ['pull', 'tap', 'bingo'] },
  { id: 'false-bingo', group: 'phone', name: ['Bingo falso', 'False bingo'], stage: { fill: 12 }, steps: ['pull', 'bingo'] },
  { id: 'not-called', group: 'phone', name: ['Tocar em número que não saiu', 'Tap a number not called'], stage: { fill: 12 }, steps: ['pull', 'wrongTap'] },
  { id: 'late', group: 'phone', name: ['Caio entra no meio e joga na próxima', 'Caio joins midway and plays the next one'], stage: { fill: 12 }, steps: ['join', 'pull', 'newRound'] },
  { id: 'kicked', group: 'phone', name: ['Bia sai do jogo', 'Bia is removed'], stage: { fill: 12 }, steps: ['kick'] },

  { id: 'asleep', group: 'trouble', name: ['Celulares bloqueados', 'Phones asleep'], stage: { fill: 12, asleep: [2, 3] }, steps: pull },
  { id: 'offline', group: 'trouble', name: ['Wi-Fi cai por 5 segundos', 'Wi-Fi drops for 5 seconds'], stage: { fill: 12 }, steps: ['cut'] },
  { id: 'bad-link', group: 'trouble', name: ['Link errado de quem sorteia', 'Wrong caller link'], stage: { fill: 12 }, steps: ['badLink'] },
]

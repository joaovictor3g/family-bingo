import './style.css'

// From the ball leaving the cage to its number filling the screen. Phones wait it out too.
export const REVEAL_MS = 1600
// How long the last ball of a tie-break is on show before the winner is named.
export const VERDICT_MS = 1900

export const LETTERS = ['B', 'I', 'N', 'G', 'O']
export const COLORS = ['bg-b', 'bg-i', 'bg-n', 'bg-g', 'bg-o']
export const column = (n) => Math.floor((n - 1) / 15)

const online = location.protocol === 'https:' // on the internet, not on the Mac at home

const text = {
  en: {
    yourName: 'Your name', join: 'Get my card', taken: 'Someone is already using that name. Add an initial.', noName: 'Type your name first.',
    offline: 'Reconnecting…', failed: online ? 'No answer from the game. Check your connection.' : 'No answer from the game. Check you are on the same Wi-Fi.', tooMany: 'The game is full.',
    wait: 'Waiting for the first number', nextRound: 'You’re in from the next round', nextRoundWhy: 'This one has already started. Your card shows up here by itself.', waits: 'next round', aim: { line: 'Goal: one line', full: 'Goal: full card' },
    goal: { line: 'Any line!', full: 'Now, the full card!' }, inARow: (n) => `${n} in a row!`, oneToGo: '1 to go!',
    auto: 'Mark numbers for me', notCalled: 'has not been called', toGo: (n) => `Not yet: ${n} to go`,
    youWon: 'You won!', won: (names, how) => `${names} got ${{ row: 'a line across', column: 'a line down', diagonal: 'a diagonal', mixed: 'a line', full: 'the full card' }[how]}`, tie: 'You have it too! Tap BINGO.',
    tied: 'It’s a tie! The highest ball decides.', tiedShort: 'It’s a tie!', tieWin: (ball) => `In the tie-break, with ${ball}`, after: (n) => `After ${n} numbers`, way: { row: 'A line across', column: 'A line down', diagonal: 'A diagonal', full: 'The full card' }, missed: (n) => `You had ${n} to go`, duel: 'Tie-break!', highest: 'Highest ball wins', untie: 'Break the tie', drawFor: (n) => `Draw ${n}’s ball`, turnOf: (n) => `${n}’s turn`, myTurn: 'Your turn!', pullMine: 'Draw my ball', meToo: 'I have it too!', tooLate: 'The tie has already been broken.', untied: (n) => `${n} won the tie-break`,
    and: ' and ', scan: 'Scan it to get your card', sameWifi: online ? 'Wi-Fi or mobile data, both work. No camera? Type' : 'Phones must be on this Wi-Fi. No camera? Type',
    players: 'Players', nobody: 'Nobody yet', start: 'Call the first number', draw: 'Next number',
    firstTo: 'Win with', startWith: { line: 'A line any way, then full card', full: 'Full card only' }, called: (n) => `${n} of 75`,
    toGoShort: (n) => `${n} to go`, needsShort: (n) => `needs ${n}`, ready: 'bingo!', playOn: { line: 'Keep going for full card' }, newRound: 'New round',
    sureNew: 'Start over with new cards for everyone?', sureKick: (n) => `Remove ${n} from the game?`, remove: 'Remove', allOut: 'All 75 numbers are out.',
    sound: 'Sound', music: 'Music', wakeSound: 'Click anywhere to turn the music on.', rolling: 'Rolling…', lever: 'Pull the lever', keys: 'Shortcuts', close: 'Close',
    keyDraw: 'Pull the lever, or break a tie', keyRepeat: 'Say the number again', keyPlayOn: 'Keep going after a win', keyNew: 'New round', keyPattern: 'Before starting: line first, or full card only', keySound: 'Sound on or off', keyMusic: 'Music on or off', keyFull: 'Full screen', keyHelp: 'This list', keySpace: 'Space', badKey: 'This link is not the caller’s link. Ask whoever set up the game for it.', round: 'Round', wins: 'wins', asleep: 'phone asleep',
  },
  pt: {
    yourName: 'Seu nome', join: 'Pegar minha cartela', taken: 'Esse nome já está em uso. Coloque uma inicial.', noName: 'Digite seu nome primeiro.',
    offline: 'Reconectando…', failed: online ? 'O jogo não respondeu. Veja sua conexão.' : 'O jogo não respondeu. Veja se está no mesmo Wi-Fi.', tooMany: 'O jogo está cheio.',
    wait: 'Esperando o primeiro número', nextRound: 'Você entra na próxima rodada', nextRoundWhy: 'Esta já começou. Sua cartela aparece aqui sozinha.', waits: 'próxima rodada', aim: { line: 'Vale: uma linha', full: 'Vale: cartela cheia' },
    goal: { line: 'Vale uma linha!', full: 'Agora, cartela cheia!' }, inARow: (n) => `${n} seguidos!`, oneToGo: 'Falta 1!',
    auto: 'Marcar os números para mim', notCalled: 'ainda não saiu', toGo: (n) => (n === 1 ? 'Ainda não: falta 1' : `Ainda não: faltam ${n}`),
    youWon: 'Você ganhou!', won: (names, how, many) => `${names} ${many ? 'fecharam' : 'fechou'} ${{ row: 'na horizontal', column: 'na vertical', diagonal: 'na diagonal', mixed: 'uma linha', full: 'a cartela' }[how]}`, tie: 'Você também fez! Toque em BINGO.',
    tied: 'Empate! A maior bola decide.', tiedShort: 'Empate!', tieWin: (ball) => `No desempate, com ${ball}`, after: (n) => `Com ${n} números sorteados`, way: { row: 'Na horizontal', column: 'Na vertical', diagonal: 'Na diagonal', full: 'Cartela cheia' }, missed: (n) => (n === 1 ? 'Para você faltava 1' : `Para você faltavam ${n}`), duel: 'Desempate!', highest: 'A maior bola ganha', untie: 'Desempatar', drawFor: (n) => `Tirar a bola de ${n}`, turnOf: (n) => `Vez de ${n}`, myTurn: 'Sua vez!', pullMine: 'Tirar minha bola', meToo: 'Eu também fiz!', tooLate: 'O desempate já acabou.', untied: (n) => `${n} venceu o desempate`,
    and: ' e ', scan: 'Leia o código e pegue sua cartela', sameWifi: online ? 'Funciona no Wi-Fi ou nos dados móveis. Sem câmera? Digite' : 'O celular precisa estar neste Wi-Fi. Sem câmera? Digite',
    players: 'Jogadores', nobody: 'Ninguém ainda', start: 'Sortear o primeiro número', draw: 'Próximo número',
    firstTo: 'Ganha com', startWith: { line: 'Linha em qualquer direção, depois cartela cheia', full: 'Só cartela cheia' }, called: (n) => `${n} de 75`,
    toGoShort: (n) => (n === 1 ? 'falta 1' : `faltam ${n}`), needsShort: (n) => `falta o ${n}`, ready: 'bingo!', playOn: { line: 'Continuar até a cartela cheia' }, newRound: 'Nova rodada',
    sureNew: 'Começar de novo com cartelas novas para todos?', sureKick: (n) => `Tirar ${n} do jogo?`, remove: 'Tirar', allOut: 'Todos os 75 números já saíram.',
    sound: 'Som', music: 'Música', wakeSound: 'Clique na tela para ligar a música.', rolling: 'Girando…', lever: 'Puxar a alavanca', keys: 'Atalhos', close: 'Fechar',
    keyDraw: 'Puxar a alavanca, ou desempatar', keyRepeat: 'Repetir o número', keyPlayOn: 'Continuar depois de uma vitória', keyNew: 'Nova rodada', keyPattern: 'Antes de começar: linha primeiro, ou só cartela cheia', keySound: 'Ligar ou desligar o som', keyMusic: 'Ligar ou desligar a música', keyFull: 'Tela cheia', keyHelp: 'Esta lista', keySpace: 'Espaço', badKey: 'Este não é o link de quem sorteia. Peça o link certo a quem preparou o jogo.', round: 'Rodada', wins: 'vitórias', asleep: 'celular bloqueado',
  },
}

// Private tabs can refuse storage; the game still works for that visit.
export const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch {} },
}

export const lang = store.get('lang') ?? 'pt'
export const t = text[lang] ?? text.pt
document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en'

export const version = `v${__VERSION__}`

export const langButton = `<button data-lang class="py-2 underline underline-offset-4">${lang === 'pt' ? 'English' : 'Português'}</button>`
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-lang]')) return
  store.set('lang', lang === 'pt' ? 'en' : 'pt')
  location.reload()
})

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const $ = (id) => document.getElementById(id)

// Touch the page only when something changed, so animations do not restart.
export function setHTML(el, html) {
  if (el._html === html) return
  el._html = html
  const focused = el.contains(document.activeElement) && document.activeElement.id
  el.innerHTML = html
  if (focused) $(focused)?.focus()
}

export async function post(action, body) {
  const res = await fetch(`/api/${action}`, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout?.(6000) })
  return res.json()
}

// Live updates. Reopens when a locked phone wakes up, since iOS drops the connection silently.
// A connection can also hang without an error, say while the server restarts. The server speaks every 15 seconds, so silence means trouble.
const ANSWER_MS = 12_000
const SILENCE_MS = 40_000
export function listen(query, onState, onStatus) {
  let source, retry, watch
  const expect = (ms) => {
    clearTimeout(watch)
    watch = setTimeout(() => {
      onStatus(false)
      open()
    }, ms)
  }
  const open = () => {
    clearTimeout(retry)
    expect(ANSWER_MS)
    source?.close()
    source = new EventSource(`/events?${query}`)
    source.addEventListener('ping', () => expect(SILENCE_MS))
    source.onmessage = (e) => {
      expect(SILENCE_MS)
      onStatus(true)
      onState(JSON.parse(e.data))
    }
    source.addEventListener('again', open) // the server ends long connections; carry on in a new one
    source.onerror = () => {
      onStatus(false)
      clearTimeout(watch)
      clearTimeout(retry)
      retry = setTimeout(open, 2000)
    }
  }
  const wake = () => document.visibilityState === 'visible' && open()
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pageshow', (e) => e.persisted && open())
  open()
  return () => {
    clearTimeout(watch)
    clearTimeout(retry)
    source.close()
    document.removeEventListener('visibilitychange', wake)
  }
}

export const currentWinners = (state) => state.winners.filter((w) => w.pattern === state.pattern)

// The balls that are out of the cage: a tie-break has a cage of its own.
export const balls = (state) => (state.duel ? state.duel.entrants.flatMap((e) => e.n ?? []) : state.called)
// The highest ball so far, and whose it is.
export const leader = ({ entrants }) => entrants.reduce((best, e) => (e.n && e.n > (best?.n ?? 0) ? e : best), null)
// Did one more ball come out between these two moments?
export const oneMore = (before, now) => Boolean(before) && !now.gone && now.round === before.round && !now.duel === !before.duel && balls(now).length === balls(before).length + 1

// Which way a line runs: across, down or diagonally.
export const direction = (cells) => ({ 1: 'row', 5: 'column' })[cells[1] - cells[0]] ?? 'diagonal'

export function winnersParts(state) {
  const winners = currentWinners(state)
  const names = winners.map((w) => w.name)
  const ways = new Set(winners.map((w) => direction(w.cells)))
  const how = state.pattern === 'full' ? 'full' : ways.size > 1 ? 'mixed' : [...ways][0]
  const list = names.length > 1 ? names.slice(0, -1).join(', ') + t.and + names.at(-1) : names[0]
  return { names: list, how: t.won('', how, names.length > 1).trim() }
}
export const winnersText = (state) => Object.values(winnersParts(state)).join(' ')

// Family bingo is marked with whatever is in the kitchen. Here, black beans.
const TURNS = [-9, 12, 172, -16, 187, 5, 166, -12, 15, 193]
export const bean = (i) => `<svg viewBox="0 10 100 80" class="absolute inset-0 m-auto h-[92%] w-[92%]" style="rotate:${TURNS[(i * 7) % 10]}deg" aria-hidden="true"><path class="fill-ink" d="M1 48C1 24 21 11 50 11s49 13 49 37c0 25-14 42-31 41-10-1-10-8-18-8s-8 7-18 8C15 90 1 73 1 48Z"/><ellipse class="fill-paper" cx="50" cy="77" rx="7" ry="2.2"/></svg>`

// A ball seen from the front, 1em across.
export const disc = (n, look = '') => `<span class="poster grid size-[1em] shrink-0 place-items-center rounded-full border-[max(2px,0.04em)] border-ink text-ink ${COLORS[column(n)]} ${look}"><span class="pt-[0.12em] text-[0.62em]">${n}</span></span>`

export const bigLetters = LETTERS.map((l, i) => `<span aria-hidden="true" class="grid place-items-center ${COLORS[i]}">${l}</span>`).join('')

// When one new number arrives, `reveal` decides when it shows; later updates wait behind it.
export function withReveal(reveal, apply) {
  let shown = null
  let waiting = null
  return async (next) => {
    if (waiting) return void (waiting = next)
    if (oneMore(shown, next)) {
      waiting = next
      await reveal(balls(next).at(-1))
      next = waiting
      waiting = null
    }
    shown = next
    apply(next)
  }
}

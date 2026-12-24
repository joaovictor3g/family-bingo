import './style.css'

// From the ball leaving the cage to its number filling the screen. Phones wait it out too.
export const REVEAL_MS = 1600

export const LETTERS = ['B', 'I', 'N', 'G', 'O']
export const COLORS = ['bg-b', 'bg-i', 'bg-n', 'bg-g', 'bg-o']
export const column = (n) => Math.floor((n - 1) / 15)

const online = location.protocol === 'https:' // on the internet, not on the Mac at home

const text = {
  en: {
    yourName: 'Your name', join: 'Get my card', taken: 'Someone is already using that name. Add an initial.', noName: 'Type your name first.',
    offline: 'Reconnecting…', failed: online ? 'No answer from the game. Check your connection.' : 'No answer from the game. Check you are on the same Wi-Fi.', tooMany: 'The game is full.',
    wait: 'Waiting for the first number', aimLine: 'Goal: one line', aimFull: 'Goal: full card',
    auto: 'Mark numbers for me', notCalled: 'has not been called', toGo: (n) => `Not yet: ${n} to go`,
    youWon: 'You won!', won: (names, full) => `${names} got ${full ? 'the full card' : 'a line'}`, tie: 'If you have it too, tap BINGO now.',
    and: ' and ', scan: 'Scan it to get your card', sameWifi: online ? 'Wi-Fi or mobile data, both work. No camera? Type' : 'Phones must be on this Wi-Fi. No camera? Type',
    players: 'Players', nobody: 'Nobody yet', start: 'Call the first number', draw: 'Next number',
    firstTo: 'Win with', line: 'A line, then full card', full: 'Full card only', called: (n) => `${n} of 75`,
    toGoShort: (n) => `${n} to go`, ready: 'bingo!', playOn: 'Keep going for full card', newRound: 'New round',
    sureNew: 'Start over with new cards for everyone?', sureKick: (n) => `Remove ${n} from the game?`, remove: 'Remove', allOut: 'All 75 numbers are out.',
    voiceOn: 'Sound on', voiceOff: 'Sound off', rolling: 'Rolling…', lever: 'Pull the lever', keys: 'Shortcuts', close: 'Close',
    keyDraw: 'Pull the lever', keyRepeat: 'Say the number again', keyPlayOn: 'Keep going for full card', keyNew: 'New round', keyPattern: 'Before starting: line first, or full card only', keySound: 'Sound on or off', keyFull: 'Full screen', keyHelp: 'This list', keySpace: 'Space', badKey: 'This link is not the caller’s link. Ask whoever set up the game for it.', round: 'Round', wins: 'wins', asleep: 'phone asleep',
  },
  pt: {
    yourName: 'Seu nome', join: 'Pegar minha cartela', taken: 'Esse nome já está em uso. Coloque uma inicial.', noName: 'Digite seu nome primeiro.',
    offline: 'Reconectando…', failed: online ? 'O jogo não respondeu. Veja sua conexão.' : 'O jogo não respondeu. Veja se está no mesmo Wi-Fi.', tooMany: 'O jogo está cheio.',
    wait: 'Esperando o primeiro número', aimLine: 'Vale: uma linha', aimFull: 'Vale: cartela cheia',
    auto: 'Marcar os números para mim', notCalled: 'ainda não saiu', toGo: (n) => (n === 1 ? 'Ainda não: falta 1' : `Ainda não: faltam ${n}`),
    youWon: 'Você ganhou!', won: (names, full, many) => `${names} ${many ? 'fecharam' : 'fechou'} ${full ? 'a cartela' : 'uma linha'}`, tie: 'Se você também fez, toque em BINGO agora.',
    and: ' e ', scan: 'Leia o código e pegue sua cartela', sameWifi: online ? 'Funciona no Wi-Fi ou nos dados móveis. Sem câmera? Digite' : 'O celular precisa estar neste Wi-Fi. Sem câmera? Digite',
    players: 'Jogadores', nobody: 'Ninguém ainda', start: 'Sortear o primeiro número', draw: 'Próximo número',
    firstTo: 'Ganha com', line: 'Linha, depois cartela cheia', full: 'Só cartela cheia', called: (n) => `${n} de 75`,
    toGoShort: (n) => (n === 1 ? 'falta 1' : `faltam ${n}`), ready: 'bingo!', playOn: 'Continuar até a cartela cheia', newRound: 'Nova rodada',
    sureNew: 'Começar de novo com cartelas novas para todos?', sureKick: (n) => `Tirar ${n} do jogo?`, remove: 'Tirar', allOut: 'Todos os 75 números já saíram.',
    voiceOn: 'Som ligado', voiceOff: 'Som desligado', rolling: 'Girando…', lever: 'Puxar a alavanca', keys: 'Atalhos', close: 'Fechar',
    keyDraw: 'Puxar a alavanca', keyRepeat: 'Repetir o número', keyPlayOn: 'Continuar até a cartela cheia', keyNew: 'Nova rodada', keyPattern: 'Antes de começar: linha primeiro, ou só cartela cheia', keySound: 'Ligar ou desligar o som', keyFull: 'Tela cheia', keyHelp: 'Esta lista', keySpace: 'Espaço', badKey: 'Este não é o link de quem sorteia. Peça o link certo a quem preparou o jogo.', round: 'Rodada', wins: 'vitórias', asleep: 'celular bloqueado',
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
export function listen(query, onState, onStatus) {
  let source, retry
  const open = () => {
    clearTimeout(retry)
    source?.close()
    source = new EventSource(`/events?${query}`)
    source.onmessage = (e) => {
      onStatus(true)
      onState(JSON.parse(e.data))
    }
    source.addEventListener('again', open) // the server ends long connections; carry on in a new one
    source.onerror = () => {
      onStatus(false)
      clearTimeout(retry)
      retry = setTimeout(open, 2000)
    }
  }
  const wake = () => document.visibilityState === 'visible' && open()
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pageshow', (e) => e.persisted && open())
  open()
  return () => {
    clearTimeout(retry)
    source.close()
    document.removeEventListener('visibilitychange', wake)
  }
}

export const currentWinners = (state) => state.winners.filter((w) => w.pattern === state.pattern)

export function winnersText(state) {
  const names = currentWinners(state).map((w) => w.name)
  const list = names.length > 1 ? names.slice(0, -1).join(', ') + t.and + names.at(-1) : names[0]
  return t.won(list, state.pattern === 'full', names.length > 1)
}

// Family bingo is marked with whatever is in the kitchen. Here, black beans.
const TURNS = [-9, 12, 172, -16, 187, 5, 166, -12, 15, 193]
export const bean = (i) => `<svg viewBox="0 10 100 80" class="absolute inset-0 m-auto h-[92%] w-[92%]" style="rotate:${TURNS[(i * 7) % 10]}deg" aria-hidden="true"><path class="fill-ink" d="M1 48C1 24 21 11 50 11s49 13 49 37c0 25-14 42-31 41-10-1-10-8-18-8s-8 7-18 8C15 90 1 73 1 48Z"/><ellipse class="fill-paper" cx="50" cy="77" rx="7" ry="2.2"/></svg>`

export const bigLetters = LETTERS.map((l, i) => `<span aria-hidden="true" class="grid place-items-center ${COLORS[i]}">${l}</span>`).join('')

// When one new number arrives, `reveal` decides when it shows; later updates wait behind it.
export function withReveal(reveal, apply) {
  let shown = null
  let waiting = null
  return async (next) => {
    if (waiting) return void (waiting = next)
    const fresh = shown && !next.gone && next.round === shown.round && next.called.length === shown.called.length + 1
    if (fresh) {
      waiting = next
      await reveal(next.called.at(-1))
      next = waiting
      waiting = null
    }
    shown = next
    apply(next)
  }
}

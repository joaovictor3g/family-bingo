// Keeps the game in memory, with a copy on disk so a restart picks up where it left off.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { newGame } from '../game.js'

export function fileStore(path) {
  let game = newGame()
  if (existsSync(path)) {
    try {
      game = JSON.parse(readFileSync(path, 'utf8'))
    } catch {
      console.warn('Could not read the saved game, starting a new one.')
    }
  }
  const save = () => {
    writeFileSync(`${path}.tmp`, JSON.stringify(game))
    renameSync(`${path}.tmp`, path)
  }
  save()
  return {
    read: async () => game,
    async update(edit) {
      const result = edit(game)
      save()
      return { result, game }
    },
  }
}

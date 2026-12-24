// Keeps the game in Postgres, because on Vercel several copies of the server can run at once.
import { neon } from '@neondatabase/serverless'

const ONLINE_FOR = 20 // seconds after a player was last seen connected

export function dbStore(url) {
  const sql = neon(url)
  let known = { version: -1, game: null }
  const learn = (version, game) => {
    if (version >= known.version) known = { version, game }
    return game
  }
  const fetch = async () => {
    const [row] = await sql`select version, game from bingo_game where id = 1`
    learn(row.version, row.game)
    return row
  }
  return {
    read: async () => (await fetch()).game,

    // Two phones can write at the same moment. The version check lets one through; the other redoes its edit.
    async update(edit) {
      for (let attempt = 0; attempt < 25; attempt++) {
        const { version, game } = await fetch()
        const before = JSON.stringify(game)
        const result = edit(game)
        const after = JSON.stringify(game)
        if (after === before) return { result, game }
        const saved = await sql`update bingo_game set game = ${after}::jsonb, version = version + 1 where id = 1 and version = ${version} returning version`
        if (saved.length) return { result, game: learn(saved[0].version, game) }
        await new Promise((done) => setTimeout(done, Math.random() * 40 * (attempt + 1)))
      }
      throw new Error('The game was too busy to save')
    },

    async poll(playerIds) {
      const [row] = await sql`
        with here as (
          insert into bingo_seen (player, seen) select distinct unnest(${playerIds}::text[]), now()
          on conflict (player) do update set seen = now() where bingo_seen.seen < now() - interval '5 seconds'
        )
        select version, case when version <> ${known.version} then game end as game,
          (select coalesce(json_agg(player), '[]') from bingo_seen where seen > now() - make_interval(secs => ${ONLINE_FOR})) as online
        from bingo_game where id = 1`
      if (row.game) learn(row.version, row.game)
      return { game: known.game, online: new Set(row.online) }
    },
  }
}

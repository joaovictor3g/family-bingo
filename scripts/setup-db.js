// Creates the tables and the one game, then prints the caller's key. Safe to run again: it keeps the game.
import { neon } from '@neondatabase/serverless'
import { randomUUID } from 'node:crypto'
import { newGame } from '../game.js'

const sql = neon(process.env.DATABASE_URL)
await sql`create table if not exists bingo_game (id int primary key, version int not null default 0, game jsonb not null)`
await sql`create table if not exists bingo_seen (player text primary key, seen timestamptz not null)`
// A longer key than at home: this address is open to the internet.
const game = { ...newGame(), hostKey: randomUUID().replaceAll('-', '').slice(0, 20) }
await sql`insert into bingo_game (id, game) values (1, ${JSON.stringify(game)}::jsonb) on conflict (id) do nothing`
const [row] = await sql`select game->>'hostKey' as key from bingo_game where id = 1`
console.log(row.key)

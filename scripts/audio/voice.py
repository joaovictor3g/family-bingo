# Records the caller's voice with Kokoro (Apache 2.0), which runs on this computer.
# Whole phrases, never single words: "um" alone comes out mumbled, "Letra B, número um!" does not.
# Usage: python voice.py <kokoro.onnx> <voices.bin> <folder for wav files> <folder for json>
import json, os, subprocess, sys
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

model, voices, out, meta = sys.argv[1:]
kokoro = Kokoro(model, voices)

ONES = 'zero um dois três quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove'.split()
TENS = {2: 'vinte', 3: 'trinta', 4: 'quarenta', 5: 'cinquenta', 6: 'sessenta', 7: 'setenta'}
EN_ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
EN_TENS = {2: 'twenty', 3: 'thirty', 4: 'forty', 5: 'fifty', 6: 'sixty', 7: 'seventy'}


def words(n, ones, tens, joint):
    if n < 20:
        return ones[n]
    return tens[n // 10] + (joint + ones[n % 10] if n % 10 else '')


LANGS = {
    'pt': dict(voice='pf_dora', lang='pt-br', speed=0.95, letters=['Bê', 'I', 'Ene', 'Gê', 'Ó'],
               number=lambda letter, n: f"Letra {letter}, número {words(n, ONES, TENS, ' e ')}!",
               lines={'goal-line': 'Atenção! Vale uma linha! Horizontal, vertical ou diagonal!', 'goal-full': 'Atenção! Agora vale a cartela cheia!', 'verge': 'Atenção! Falta só um!', 'streak3': 'Três seguidos! Que sorte!',
                      'streak4': 'Quatro seguidos! Está pegando fogo!', 'streak5': 'Cinco seguidos! Ninguém segura!', 'streak6': 'Inacreditável! Não para mais!', 'bingo-row': 'Bingo! Linha na horizontal!', 'bingo-column': 'Bingo! Linha na vertical!', 'bingo-diagonal': 'Bingo! Linha na diagonal!', 'bingo-full': 'Bingo! Cartela cheia!',
                      'tie': 'Empate! Cada um tira uma bola, e a maior ganha!', 'tie-win': 'Acabou o empate! A maior bola ganhou!'}),
    'en': dict(voice='af_heart', lang='en-us', speed=0.95, letters='BINGO',
               number=lambda letter, n: f"Letter {letter}, number {words(n, EN_ONES, EN_TENS, '-')}!",
               lines={'goal-line': 'Attention! Any line wins! Across, down or diagonal!', 'goal-full': 'Attention! We are playing for the full card!', 'verge': 'Careful now! Just one to go!', 'streak3': 'Three in a row! How lucky!',
                      'streak4': 'Four in a row! On fire!', 'streak5': 'Five in a row! Unstoppable!', 'streak6': 'Unbelievable! It just keeps going!', 'bingo-row': 'Bingo! A line across!', 'bingo-column': 'Bingo! A line down!', 'bingo-diagonal': 'Bingo! A diagonal!', 'bingo-full': 'Bingo! A full card!',
                      'tie': 'It is a tie! Everyone draws a ball, and the highest one wins!', 'tie-win': 'The tie is broken! The highest ball wins!'}),
}


def speak(text, voice, lang, speed):
    sound, rate = kokoro.create(text, voice=voice, lang=lang, speed=speed)
    loud = np.flatnonzero(np.abs(sound) > 0.012)
    sound = sound[max(0, loud[0] - rate // 50): loud[-1] + rate // 12].copy()
    fade = rate // 100
    sound[:fade] *= np.linspace(0, 1, fade)
    sound[-fade:] *= np.linspace(1, 0, fade)
    # Every phrase at the same strength before the shared finishing below.
    return sound / np.sqrt(np.mean(sound[np.abs(sound) > 0.02] ** 2)) * 0.12, rate


for code, spec in LANGS.items():
    rate = 24000
    say = lambda text: speak(text, spec['voice'], spec['lang'], spec['speed'])[0]
    clips = {str(n): say(spec['number'](spec['letters'][(n - 1) // 15], n)) for n in range(1, 76)}
    clips |= {name: say(text) for name, text in spec['lines'].items()}
    at, tape, marks = 0.3, [np.zeros(int(rate * 0.3), 'float32')], {}
    for name, sound in clips.items():
        marks[name] = [round(at, 3), round(len(sound) / rate, 3)]
        tape += [sound, np.zeros(int(rate * 0.25), 'float32')]
        at += len(sound) / rate + 0.25
    raw = f'{out}/voice-{code}-raw.wav'
    sf.write(raw, np.concatenate(tape), rate, subtype='FLOAT')
    # Cut the rumble, lift the consonants, press it together and bring it up: heard across a noisy room.
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af',
                    'highpass=f=110,equalizer=f=250:t=q:w=1:g=-2,equalizer=f=3200:t=q:w=0.9:g=5,acompressor=threshold=-26dB:ratio=5:attack=4:release=90:makeup=8dB,loudnorm=I=-11:TP=-1:LRA=5,alimiter=limit=0.89',
                    '-ar', '24000', f'{out}/voice-{code}.wav'], check=True)
    json.dump(marks, open(f'{meta}/voice-{code}.json', 'w'), separators=(',', ':'))
    print(code, round(at, 1), 'seconds')

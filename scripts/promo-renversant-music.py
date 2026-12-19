"""Calm procedural score for the Renversant announcement video.

Piano from the site's vendored MusyngKite samples (MIT), warm sine pad and bass, a few soft bells for the cubes
that fly off. F major, 84 BPM: two 4-bar phrases (22.9 s), then the home chord rings under the end card.
Run from the repo root: python scripts/promo-renversant-music.py <out.wav> [--bpm 84] [--seed 3]
"""
import argparse
import subprocess
from pathlib import Path

import numpy as np

SR = 44100
SAMPLES = Path('public/assets/jeux/tempo/samples/piano')
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
PIANO_MIDIS = [40, 43, 46, 49, 52, 55, 58, 61, 64, 67, 70, 73, 76, 79]

ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('--bpm', type=float, default=84)
ap.add_argument('--seed', type=int, default=3)
args = ap.parse_args()
rng = np.random.default_rng(args.seed)
BEAT = 60 / args.bpm
BAR = 4 * BEAT


def name(m):
    return f'{NAMES[m % 12]}{m // 12 - 1}'


_cache = {}


def sample(m):
    if m not in _cache:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(SAMPLES / f'{name(m)}.mp3'), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                             capture_output=True, check=True).stdout
        _cache[m] = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
    return _cache[m]


def piano_note(m, dur, vel):
    base = min(PIANO_MIDIS, key=lambda b: (abs(b - m), b))
    s = sample(base)
    ratio = 2 ** ((m - base) / 12)
    n = int(len(s) / ratio)
    idx = np.arange(n) * ratio
    out = np.stack([np.interp(idx, np.arange(len(s)), s[:, c]) for c in (0, 1)], axis=1)
    hold = int((dur + 0.25) * SR)
    if len(out) > hold:
        rel = int(0.35 * SR)
        out = out[: hold + rel]
        out[hold:] *= np.linspace(1, 0, len(out) - hold)[:, None]
    return out * vel


def env(n, a, r):
    e = np.ones(n)
    na, nr = min(n, int(a * SR)), min(n, int(r * SR))
    e[:na] = np.linspace(0, 1, na) ** 2
    if nr:
        e[-nr:] *= np.linspace(1, 0, nr) ** 1.5
    return e


def sine_voice(f, dur, amp, a=1.2, r=1.6, tri=0.12, detune=3):
    n = int((dur + r) * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for ch, cents in ((0, -detune), (1, detune)):
        ff = f * 2 ** (cents / 1200)
        ph = 2 * np.pi * ff * t
        # A sine with a little of a soft triangle's colour: warm, never a raw saw.
        out[:, ch] = np.sin(ph) + tri * (2 / np.pi) * np.arcsin(np.sin(ph))
    return out * (env(n, a, r) * amp)[:, None]


def bell(f, amp):
    n = int(2.6 * SR)
    t = np.arange(n) / SR
    s = (np.sin(2 * np.pi * f * t) * np.exp(-t * 2.2) + 0.35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 5)
         + 0.12 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 9))
    s *= env(n, 0.004, 0.2)
    return np.stack([s, s], axis=1) * amp


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


F, A, C, D, E, G, Bb = 53, 57, 60, 62, 64, 67, 58  # F3 A3 C4 D4 E4 G4 Bb3
# Bars: (pad chord, bass roots on beats 1 and 3, left-hand broken chord)
CHORDS = [
    ([F - 12 + 12, A, C, E], [41, 48], [41, 48, 57, 52]),        # Fmaj7
    ([A - 12 + 12, C, E, G], [45, 52], [45, 52, 60, 55]),        # Am7
    ([D - 12, F, A, C, E], [38, 45], [38, 45, 53, 52]),          # Dm9
    ([Bb - 12, D, F, A], [46, 48], [46, 53, 57, 48]),            # Bbmaj7 -> C
]
CHORDS2 = CHORDS[:3] + [([Bb - 12, D, F, A, C], [46, 48], [46, 53, 57, 55])]
# Melody: (beat in phrase, midi, beats). Phrase 1 then its answer.
MEL1 = [(0, 69, 1), (1, 72, 1), (2, 76, 2), (4, 76, 1), (5, 74, 1), (6, 72, 2), (8, 77, 1), (9, 76, 1), (10, 74, 1),
        (11, 69, 1), (12, 74, 2), (14, 72, 2)]
MEL2 = [(0, 69, 1), (1, 72, 1), (2, 77, 2), (4, 79, 1), (5, 76, 1), (6, 72, 2), (8, 74, 1), (9, 76, 1), (10, 77, 1),
        (11, 81, 1), (12, 79, 2), (14, 76, 1), (15, 72, 1)]
BELLS = [(2.5, 84), (6.5, 81), (10.5, 89), (13.5, 86)]

total = 8 * BAR + 3.6
mix = {k: np.zeros((int(total * SR) + SR, 2)) for k in ('piano', 'pad', 'bass', 'bell')}


def put(track, t, x):
    i = int(t * SR)
    j = min(len(mix[track]), i + len(x))
    mix[track][i:j] += x[: j - i]


def human():
    return rng.normal(0, 0.007)


for phrase, (chords, mel) in enumerate(((CHORDS, MEL1), (CHORDS2, MEL2))):
    p0 = phrase * 4 * BAR
    for b, (pad, bass, lh) in enumerate(chords):
        t0 = p0 + b * BAR
        for m in pad:
            put('pad', t0, sine_voice(hz(m), BAR, 0.05 / len(pad) * 4))
        put('bass', t0, sine_voice(hz(bass[0]), 2 * BEAT - 0.05, 0.16, a=0.06, r=0.5, tri=0.05, detune=0))
        put('bass', t0 + 2 * BEAT, sine_voice(hz(bass[1]), 2 * BEAT - 0.05, 0.13, a=0.06, r=0.5, tri=0.05, detune=0))
        for k, m in enumerate(lh):
            put('piano', t0 + k * BEAT + human(), piano_note(m, BEAT * 1.6, 0.22 * rng.uniform(0.85, 1.05) * (1.1 if k == 0 else 1)))
    for beat, m, beats in mel:
        put('piano', p0 + beat * BEAT + human(), piano_note(m, beats * BEAT * 0.95, 0.42 * rng.uniform(0.9, 1.05)))
    if phrase == 1:
        for beat, m in BELLS:
            put('bell', p0 + beat * BEAT, bell(hz(m), 0.035))

# The home chord to end on, left to ring under the end card.
tEnd = 8 * BAR
for m in [F, A, C, E, G]:
    put('pad', tEnd, sine_voice(hz(m), 2.5 * BAR, 0.05, a=0.8, r=3.5))
put('bass', tEnd, sine_voice(hz(41), 2 * BAR, 0.16, a=0.06, r=3, tri=0.05, detune=0))
for k, m in enumerate([41, 48, 57, 64, 72, 77]):
    put('piano', tEnd + k * 0.11, piano_note(m, 3 * BAR, 0.3 if m < 70 else 0.38))
put('bell', tEnd + 0.7, bell(hz(89), 0.03))


def reverb(x, secs=2.2, wet=0.2):
    n = int(secs * SR)
    t = np.arange(n) / SR
    ir = rng.normal(0, 1, (n, 2)) * np.exp(-t * 6.9 / secs)[:, None]
    # Darker tail: a one-pole low-pass on the impulse.
    a = 0.55
    for ch in (0, 1):
        y = ir[:, ch]
        for i in range(1, 4):
            y[i:] = a * y[i:] + (1 - a) * y[:-i]
    ir /= np.sqrt((ir ** 2).sum(axis=0))
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    out = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], size) * np.fft.rfft(ir[:, c], size), size)[: len(x)] for c in (0, 1)], axis=1)
    return x * (1 - wet) + out * wet * 1.6


# The soundfont's mp3s are quiet (about -24 dBFS peaks): the piano leads, the pad and bass sit under it.
GAIN = {'piano': 23.0, 'pad': 0.44, 'bass': 0.26, 'bell': 3.2}
for k in mix:
    mix[k] *= GAIN[k]
    r = np.sqrt((mix[k] ** 2).mean())
    print(f'  {k:6s} rms {20 * np.log10(r + 1e-12):6.1f} dB')
piano = mix['piano']
piano[:, 0] *= 1.04
piano[:, 1] *= 0.96
dry = piano + mix['pad'] + mix['bass'] + mix['bell'] * np.array([0.9, 1.1])
out = reverb(dry)
out = out[: int(total * SR)]
fade = int(2.0 * SR)
out[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
out /= max(1e-9, np.abs(out).max()) / 0.7
pcm = (np.clip(out, -1, 1) * 32767).astype('<i2')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'highpass=f=45:poles=2,treble=g=3:f=5000', args.out], input=pcm.tobytes(), check=True)
print(f'{args.out}: {total:.1f} s, bar {BAR:.3f} s, 8 bars + ring-out')

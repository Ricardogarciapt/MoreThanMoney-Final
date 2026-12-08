# Junta as partes do vídeo, a voz e uma cama musical sintetizada (sem direitos), normaliza a -14 LUFS.
# uso: python3 mux.py <pasta-out> <saida.mp4>
import sys, subprocess, wave, numpy as np
d, out = sys.argv[1], sys.argv[2]
SR = 44100
with wave.open(f'{d}/voz.wav') as w: n = w.getnframes()
dur = n / SR
t = np.arange(n) / SR
# Am – F – C – G, 4 s por acorde, pad suave com batimento lento
acordes = [[220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [130.81, 196.0, 261.63], [196.0, 246.94, 293.66]]
pad = np.zeros(n, np.float32)
for k, ac in enumerate(acordes):
    m = ((t // 4) % 4) == k
    env = np.clip(np.minimum((t % 4) / 1.2, (4 - t % 4) / 1.2), 0, 1)
    for f in ac:
        pad += m * env * (np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 2 * t + .3)) * (1 + .15 * np.sin(2 * np.pi * .2 * t))
pad += .25 * np.sin(2 * np.pi * 55 * t) * (0.6 + 0.4 * np.sin(2 * np.pi * .125 * t))
pad *= np.clip(np.minimum(t / 3, (dur - t) / 3), 0, 1)
pad = pad / np.abs(pad).max() * .5
with wave.open(f'{d}/musica.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((pad * 32767).astype(np.int16).tobytes())
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{d}/video.parts.txt', '-c', 'copy', f'{d}/video-mudo.mp4'], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{d}/video-mudo.mp4', '-i', f'{d}/voz.wav', '-i', f'{d}/musica.wav',
                '-filter_complex',
                '[1:a]asplit=2[v1][v2];[2:a]lowpass=f=1800,volume=0.16[m];[m][v1]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[md];'
                '[v2][md]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]',
                '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-shortest', '-movflags', '+faststart', out], check=True)
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', out, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
print(out, [l.strip() for l in r.splitlines() if l.strip().startswith('I:')][-1])

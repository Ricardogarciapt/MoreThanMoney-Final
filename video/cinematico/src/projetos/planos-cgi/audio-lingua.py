#!/usr/bin/env python3
"""Narração FR/EN do anúncio dos novos planos, na voz do Ricardo (Fish), encaixada nos tempos do PT.
  python3 audio-lingua.py <fr|en> <pasta-trabalho>
Cada frase entra no início da frase PT correspondente; se for mais longa que a janela, acelera até 1,22×.
Escreve legendas-<l>.json (blocos de até 4 palavras) aqui e <pasta>/pla-narracao-<l>.wav."""
import json, os, subprocess, sys, wave
import numpy as np
L, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
AQUI = os.path.dirname(os.path.abspath(__file__)); SR = 48000; TOTAL = 65.0
FR = [  # (texto da legenda, fala)
 ("Dès janvier, MoreThanMoney passe à un seul plan.", None),
 ("Le pack à 35 € prend fin. Il reste le Premium, à 65 € par mois.", "Le pack à 35 euros prend fin. Il reste le Premium, à 65 euros par mois."),
 ("Et ce n'est pas payer plus. C'est tout réunir au même endroit.", None),
 ("L'app MTM System avec MTM Auto. Cours, formations, mentor IA et ton compte de courtier connecté.", None),
 ("MTM Charts, pour trader directement depuis le graphique.", None),
 ("Tous les scanners en direct. Les apps de marque personnelle et d'UGC.", None),
 ("Le marketplace, où tu touches jusqu'à 80 % de chaque vente que tu recommandes.", "Le marketplace, où tu touches jusqu'à 80 pour cent de chaque vente que tu recommandes."),
 ("La formation leadership IB et la communauté avec tous les cours.", None),
 ("Pourquoi ? Chaque client nous coûte environ 30 € par mois en serveurs, IA et hébergement.", "Pourquoi ? Chaque client nous coûte environ 30 euros par mois en serveurs, IA et hébergement."),
 ("Et chaque cours en direct a un enregistrement et des formateurs à payer.", None),
 ("Maintenant, si tu as un compte chez un de nos courtiers partenaires, avec au moins 350 €, toujours,", "Maintenant, si tu as un compte chez un de nos courtiers partenaires, avec au moins 350 euros, toujours,"),
 ("tu paies seulement 35 €. Tu es MTM Founder, avec accès à tout et le mentorat VIP.", "tu paies seulement 35 euros. Tu es MTM Founder, avec accès à tout et le mentorat VIP."),
 ("Et le courtier te donne en plus un bonus de 100 à 150 % sur le dépôt.", "Et le courtier te donne en plus un bonus de 100 à 150 pour cent sur le dépôt."),
 ("Ceux qui ont déjà un pack actif gardent leurs conditions.", None),
 ("Tu veux l'activer ? Écris-moi sur WhatsApp.", None)]
EN = [
 ("From January, MoreThanMoney moves to one single plan.", None),
 ("The 35 € pack ends. Premium stays, at 65 € a month.", "The 35 euro pack ends. Premium stays, at 65 euros a month."),
 ("And it's not charging more. It's everything in one place.", None),
 ("The MTM System app with MTM Auto. Lessons, courses, an AI mentor and your broker account connected.", None),
 ("MTM Charts, so you can trade straight from the chart.", None),
 ("All the scanners, live. The personal brand and UGC apps.", None),
 ("The marketplace, where you earn up to 80 % of every sale you refer.", "The marketplace, where you earn up to 80 percent of every sale you refer."),
 ("IB leadership training and the community with all the courses.", None),
 ("Why? Each client costs us about 30 € a month in servers, AI and hosting.", "Why? Each client costs us about 30 euros a month in servers, AI and hosting."),
 ("And every live class has recording and educators to pay.", None),
 ("Now, if you have an account with one of our partner brokers, with at least 350 €, always,", "Now, if you have an account with one of our partner brokers, with at least 350 euros, always,"),
 ("you only pay 35 €. You're an MTM Founder, with access to everything and VIP mentoring.", "you only pay 35 euros. You're an MTM Founder, with access to everything and VIP mentoring."),
 ("And the broker also gives you a 100 to 150 % bonus on your deposit.", "And the broker also gives you a 100 to 150 percent bonus on your deposit."),
 ("If you already have an active pack, you keep your terms.", None),
 ("Want to activate it? Message me on WhatsApp.", None)]
FRASES = FR if L == 'fr' else EN
PT = json.load(open(os.path.join(AQUI, 'legendas.json')))
grupos = [[PT[0]]]
for a, b in zip(PT, PT[1:]):
    (grupos.append([b]) if b[0] - a[1] > 0.2 else grupos[-1].append(b))
assert len(grupos) == len(FRASES), len(grupos)
inicios = [g[0][0] for g in grupos]

def tts(texto, saida):
    if os.path.exists(saida) and os.path.getsize(saida) > 2000: return
    corpo = json.dumps({'text': texto, 'reference_id': '1e0fa8b490c744acba94da72710e6db2', 'format': 'mp3', 'mp3_bitrate': 192, 'normalize': True, 'latency': 'normal'})
    for _ in range(4):
        r = subprocess.run(['curl', '-s', '-o', saida, '-w', '%{http_code}', 'https://api.fish.audio/v1/tts', '-H', 'Authorization: Bearer proxy', '-H', 'Content-Type: application/json', '-H', 'model: s2.1-pro-free', '--data-binary', corpo], capture_output=True, text=True)
        if r.stdout.strip() == '200' and os.path.getsize(saida) > 2000: return
    raise SystemExit('sem voz ' + saida)

def ler(mp3, tempo=1.0):
    af = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
    if tempo > 1.001: af += f',atempo={tempo:.3f}'
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-af', af, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    return np.frombuffer(pcm, np.int16).astype(np.float32) / 32768

voz = np.zeros(int(TOTAL * SR), np.float32); leg = []
for i, (txt, fala) in enumerate(FRASES):
    mp3 = os.path.join(OUT, f'pla-{L}-{i+1:02d}.mp3'); tts(fala or txt, mp3)
    a = ler(mp3); ini = inicios[i]; fim = inicios[i + 1] - 0.12 if i + 1 < len(inicios) else TOTAL - 1.5
    janela = fim - ini; dur = len(a) / SR; k = 1.0
    if dur > janela: k = min(1.22, dur / janela); a = ler(mp3, k); dur = len(a) / SR
    print(f'{i+1:2d} janela {janela:5.2f} fala {dur:5.2f} tempo x{k:.2f}' + ('  <-- passa' if dur > janela + 0.05 else ''))
    i0 = int(ini * SR); voz[i0:i0 + len(a)] += a[:len(voz) - i0]
    pal = txt.split(); blocos = [pal[j:j + 4] for j in range(0, len(pal), 4)]
    pesos = [sum(len(w) + 2 for w in b) for b in blocos]; tot = sum(pesos); t = ini
    for b, p in zip(blocos, pesos):
        d = dur * p / tot; leg.append([round(t, 2), round(t + d - 0.04, 2), ' '.join(b)]); t += d
with wave.open(os.path.join(OUT, f'pla-narracao-{L}.wav'), 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(voz, -1, 1) * 32767).astype(np.int16).tobytes())
json.dump(leg, open(os.path.join(AQUI, f'legendas-{L}.json'), 'w'), ensure_ascii=False)
print('feito', L)

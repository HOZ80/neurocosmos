// ORKA'NIN DENİZ KABUĞU EVİ (dış + iç) ve Öztuğ'un hediye çizimleri. Kontursuz düz şekil, koyu-açık
// iki ton, ışık lekeleri: okyanus sahnesindeki Freepik parçalarıyla aynı dil ve renkler. Ev, kalamar
// ve deniz kabuğu elle çizildi; balık, mercan, bitki, yıldız ve istiridye Freepik (Designed by Freepik).
import { PARCA } from './okyanusData'
import { BUYUK } from './okyanusData2'
import { TURUNCU } from './okyanusData3'
import type { Ink } from './deniz'
const n = (v: number) => +v.toFixed(1)
const p = (d: string, f: string, x = '') => `<path d="${d}" fill="${f}"${x}/>`
const e = (x: number, y: number, rx: number, ry: number, f: string, r = 0) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}"${r ? ` transform="rotate(${r} ${n(x)} ${n(y)})"` : ''}/>`
const hepsi: Record<string, { w: number; h: number; s: [string, string][] }> = { ...(PARCA as any), ...(BUYUK as any), turuncu: TURUNCU as any }
// hazır parçayı koy: x orta, y taban, h yükseklik
export const parca = (ad: string, c: Ink, x: number, y: number, h: number, ayna = false, don = 0) => { const q = hepsi[ad], k = h / q.h; return `<g transform="translate(${x} ${y}) rotate(${don}) scale(${(ayna ? -k : k).toFixed(3)} ${k.toFixed(3)}) translate(${-q.w / 2} ${-q.h})">${q.s.filter(([f]) => f !== '#90d7ec').map(([f, d]) => p(d, c(f))).join('')}</g>` }
const kirp = (id: string, d: string, ic: string) => `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${ic}</g>`

// ── RENKLER (Freepik serisinden) ──
const K = { krem: '#fbe3c4', kremA: '#fff2de', kremK: '#f0c497', kremKK: '#dfa26c', tur: '#efb27a', turA: '#f9d7a5', turK: '#e08b4c', turKK: '#c36c42', pem: '#e58f95', pemA: '#f3bcbb', pemK: '#d06a74', pemKK: '#a94a59', tah: '#b56a48', tahA: '#cf8558', tahK: '#8a4438', tahKK: '#6a3032', cam: '#4db3c1', camA: '#a9dfe3', tas: '#f3c9b0', tasA: '#fde3d0', tasK: '#d99c80' }

// ── KULE: üst üste oturan, kaburgalı kıvrımlar ──
function kivrim(id: string, cx: number, cy: number, w: number, h: number, don: number, c: Ink, kab: number) {
  const g = (W: number, H: number) => `M${n(-W)} ${n(H * .1)}C${n(-W * 1.02)} ${n(-H * .52)} ${n(-W * .66)} ${n(-H * .78)} 0 ${n(-H * .8)}C${n(W * .66)} ${n(-H * .78)} ${n(W * 1.02)} ${n(-H * .52)} ${n(W)} ${n(H * .1)}C${n(W * .96)} ${n(H * .62)} ${n(W * .5)} ${n(H * .84)} 0 ${n(H * .86)}C${n(-W * .5)} ${n(H * .84)} ${n(-W * .96)} ${n(H * .62)} ${n(-W)} ${n(H * .1)}Z`
  let ic = p(g(w, h), c(K.tur))
  for (let i = 0; i < kab; i++) {   // kaburgalar: kenara yaklaştıkça daralır
    const a0 = -1.35 + 2.7 * (i + .12) / kab, a1 = -1.35 + 2.7 * (i + .56) / kab, x0 = Math.sin(a0) * w, x1 = Math.sin(a1) * w, b = .16
    ic += p(`M${n(x0 * (1 - b))} ${n(-h * .84)}C${n(x0 * 1.06)} ${n(-h * .3)} ${n(x0 * 1.06)} ${n(h * .4)} ${n(x0 * (1 - b))} ${n(h * .9)}L${n(x1 * (1 - b))} ${n(h * .9)}C${n(x1 * 1.06)} ${n(h * .4)} ${n(x1 * 1.06)} ${n(-h * .3)} ${n(x1 * (1 - b))} ${n(-h * .84)}Z`, c(i < kab * .62 ? K.turA : '#f1c18c'))
  }
  ic += p(`M${n(w * .5)} ${n(-h)}C${n(w * .86)} ${n(-h * .3)} ${n(w * .7)} ${n(h * .5)} ${n(-w * .3)} ${n(h * .9)}L${n(w * 1.1)} ${n(h)}L${n(w * 1.1)} ${n(-h)}Z`, c(K.turK), ' opacity=".5"')
  ic += p(`M${n(-w * 1.05)} ${n(h * .28)}C${n(-w * .5)} ${n(h * .74)} ${n(w * .5)} ${n(h * .74)} ${n(w * 1.05)} ${n(h * .28)}L${n(w * 1.05)} ${n(h)}L${n(-w * 1.05)} ${n(h)}Z`, c(K.turKK), ' opacity=".42"')
  ic += e(-w * .52, -h * .34, w * .13, h * .16, c(K.kremA), -28) + e(-w * .3, -h * .5, w * .05, h * .07, c(K.kremA))
  return `<g transform="translate(${n(cx)} ${n(cy)}) rotate(${don})">${kirp(id, g(w, h), ic)}</g>`
}
export const pencere = (x: number, y: number, r: number, c: Ink, gece: boolean) => {
  const cam = gece ? '#fec24a' : K.cam, camA = gece ? '#ffe08e' : K.camA, m = gece ? (f: string) => f : c
  return (gece ? `<circle cx="${x}" cy="${y}" r="${r * 1.9}" fill="#fec24a" opacity=".13"/>` : '') + e(x + 3, y + 5, r * 1.02, r * 1.02, c(K.kremKK)) + e(x, y, r, r, c(K.tasK)) + e(x - 1.5, y - 2, r * .95, r * .95, c(K.tas)) + p(`M${n(x - r * .84)} ${n(y - r * .28)}C${n(x - r * .7)} ${n(y - r * .78)} ${n(x - r * .1)} ${n(y - r * .98)} ${n(x + r * .3)} ${n(y - r * .84)}C${n(x - r * .1)} ${n(y - r * .8)} ${n(x - r * .6)} ${n(y - r * .6)} ${n(x - r * .84)} ${n(y - r * .28)}Z`, c(K.tasA))
    + e(x, y, r * .7, r * .7, c(K.tahK)) + e(x, y + r * .04, r * .64, r * .64, m(cam)) + p(`M${n(x - r * .5)} ${n(y + r * .36)}L${n(x + r * .22)} ${n(y - r * .56)}L${n(x + r * .5)} ${n(y - r * .4)}L${n(x - r * .24)} ${n(y + r * .6)}Z`, m(camA))
    + `<rect x="${n(x - r * .06)}" y="${n(y - r * .68)}" width="${n(r * .12)}" height="${n(r * 1.36)}" fill="${c(K.tah)}"/><rect x="${n(x - r * .68)}" y="${n(y - r * .06)}" width="${n(r * 1.36)}" height="${n(r * .12)}" fill="${c(K.tah)}"/>`
}
// ── DIŞ ── viewBox 0 0 640 640; zemin y 590, kapı ortası x 312
export const DIS = { w: 640, h: 640, zemin: 590, kapiX: 312 }
export function evDis(c: Ink, gece: boolean): string {
  let s = ''
  // arkadaki bitkiler
  s += `<g class="ke-ot" style="transform-origin:120px 560px">${parca('uzun', c, 116, 566, 250)}</g><g class="ke-ot b" style="transform-origin:548px 560px">${parca('uzun', c, 548, 566, 226, true)}</g>`
  s += parca('pembe', c, 500, 330, 170, true, 14) + parca('mor', c, 128, 330, 118, false, -20)
  s += e(320, 592, 262, 20, c('#e39a56'))
  // kule (alttan üste)
  const T: [number, number, number, number, number, number][] = [[322, 206, 132, 52, 5, 9], [334, 152, 104, 42, 6, 8], [345, 106, 77, 34, 7, 7], [355, 68, 52, 26, 8, 6], [363, 38, 31, 19, 9, 5]]
  s += T.map(([x, y, w, h, d, k], i) => kivrim('kk' + i, x, y, w, h, d, c, k)).join('')
  s += p('M352 26C350 12 358 -2 369 -8C378 0 382 14 379 28C371 34 358 33 352 26Z', c(K.tur)) + p('M358 20C357 10 362 1 368 -3C368 6 366 14 364 22Z', c(K.turA))
  // gövde
  const G = 'M100 470C92 372 168 262 316 258C462 262 542 368 534 470C532 530 508 578 484 592L150 592C124 578 104 530 100 470Z'
  s += kirp('kg', G, p(G, c(K.krem)) + p('M404 250C486 330 498 470 398 600L560 610L560 250Z', c(K.kremK), ' opacity=".62"') + p('M470 280C520 380 514 500 452 600L560 610L560 270Z', c(K.kremKK), ' opacity=".55"') + p('M90 548C200 578 420 582 550 540L550 620L90 620Z', c(K.kremKK), ' opacity=".5"')
    + p('M80 300C200 376 440 380 560 290L560 250L80 250Z', c(K.kremKK), ' opacity=".62"') + e(142, 446, 13, 30, c(K.kremA), 10) + e(140, 492, 7, 11, c(K.kremA), 4) + e(236, 556, 16, 6, c(K.kremK), 8) + e(398, 388, 10, 6, c(K.kremK)) + e(384, 372, 5, 3.5, c(K.kremK)) + e(246, 392, 8, 5, c(K.kremK)))
  // saçak: tarak kabuğu, alt kenarı dalgalı
  const N = 9, bx = (u: number) => 590 - 540 * u, by = (u: number) => 330 - 46 * Math.sin(Math.PI * u) + 14 * Math.sin(Math.PI * 2 * u)
  const alt = (dy: number, g: number) => { let d = ''; for (let i = 0; i < N; i++) { const u0 = i / N, u1 = (i + 1) / N, m = (u0 + u1) / 2; d += `C${n(bx(u0) - 4)} ${n(by(u0) + dy + g)} ${n(bx(m) + 14)} ${n(by(m) + dy + g * 1.15)} ${n(bx(m))} ${n(by(m) + dy + g * 1.15)}C${n(bx(m) - 14)} ${n(by(m) + dy + g * 1.15)} ${n(bx(u1) + 4)} ${n(by(u1) + dy + g)} ${n(bx(u1))} ${n(by(u1) + dy)}` } return d }
  const ust = 'M50 330C36 300 62 278 104 262C160 240 190 196 322 190C452 194 486 236 530 256C572 274 606 298 590 330'
  s += p(ust + alt(14, 22) + 'Z', c(K.pemKK))
  let ic = p(ust + alt(0, 24) + 'Z', c(K.pem))
  for (let i = 0; i < N; i++) { const u0 = (i + .04) / N, u1 = (i + .4) / N; ic += p(`M322 170C${n(322 + (bx(u0) - 322) * .55)} ${n(188)} ${n(bx(u0))} ${n(by(u0) - 44)} ${n(bx(u0))} ${n(by(u0) + 30)}L${n(bx(u1))} ${n(by(u1) + 30)}C${n(bx(u1))} ${n(by(u1) - 44)} ${n(322 + (bx(u1) - 322) * .55)} 188 322 170Z`, c(i < 4 ? K.pemK : '#d97b83')) }
  ic += p('M180 236C230 262 420 266 470 232L470 180L180 180Z', c(K.pemKK), ' opacity=".5"')
  ic += e(118, 284, 24, 8, c(K.pemA), -24) + e(158, 266, 7, 4, c(K.pemA), -24) + e(520, 286, 13, 6, c(K.pemA), 28)
  s += kirp('ks', ust + alt(0, 24) + 'Z', ic)
  s += `<path d="M590 330${alt(-1, 24)}" fill="none" stroke="${c(K.pemA)}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`
  // saçağın üstündeki küçük bahçe
  s += parca('beyin', c, 436, 262, 46, false, 14) + parca('mor', c, 392, 250, 62, true, 4) + parca('yildiz', c, 222, 258, 42, false, -16)
  // pencereler
  s += pencere(192, 448, 45, c, gece) + pencere(438, 446, 47, c, gece)
  // kapı: taş kemer + ahşap kanat (açılır)
  const X = 312, KP = `M${X - 48} 592L${X - 48} 470C${X - 48} 426 ${X - 24} 408 ${X} 408C${X + 24} 408 ${X + 48} 426 ${X + 48} 470L${X + 48} 592Z`
  s += p(`M${X - 78} 594L${X - 78} 470C${X - 78} 404 ${X - 38} 376 ${X} 376C${X + 38} 376 ${X + 78} 404 ${X + 78} 470L${X + 78} 594Z`, c(K.kremKK), ' opacity=".7"')
  s += p(KP, gece ? '#f6a93c' : c(K.tahKK)) + (gece ? '' : e(X, 520, 34, 60, c('#7f3b38')))
  s += `<g class="ke-kapi" style="transform-origin:${X - 48}px 520px">` + kirp('kp', KP, p(KP, c(K.tah)) + [-46, -18, 10, 38].map((q, i) => `<rect x="${X + q}" y="400" width="${i % 2 ? 15 : 17}" height="200" fill="${c(i % 2 ? K.tahA : '#c0764f')}"/>`).join('') + [-20, 8, 36].map(q => `<rect x="${X + q - 2}" y="400" width="3" height="200" fill="${c(K.tahK)}"/>`).join('') + p(`M${X + 20} 400C${X + 40} 440 ${X + 36} 540 ${X + 22} 600L${X + 60} 600L${X + 60} 400Z`, c(K.tahK), ' opacity=".35"') + p(`M${X - 50} 556C${X - 10} 562 ${X + 20} 562 ${X + 50} 556L${X + 50} 566C${X + 20} 572 ${X - 10} 572 ${X - 50} 566Z`, c(K.tahK)))
    + e(X, 466, 22, 22, c(K.turKK)) + e(X - 1, 465, 19.5, 19.5, c(K.turA)) + e(X, 466, 14, 14, gece ? '#fec24a' : c(K.cam)) + p(`M${X - 10} 473L${X + 4} 454L${X + 10} 458L${X - 4} 477Z`, gece ? '#ffe08e' : c(K.camA)) + e(X + 32, 520, 6, 6, c(K.turKK)) + e(X + 31, 519, 4.6, 4.6, c(K.turA)) + '</g>'
  const TAS: [number, number, number, number, number][] = [[-63, 578, 17, 15, 0], [-64, 546, 16, 16, 0], [-64, 513, 17, 16, 0], [-63, 480, 16, 16, 4], [-55, 447, 17, 16, 24], [-35, 418, 17, 16, 46], [0, 404, 20, 17, 0], [35, 418, 17, 16, -46], [55, 447, 17, 16, -24], [63, 480, 16, 16, -4], [64, 513, 17, 16, 0], [64, 546, 16, 16, 0], [63, 578, 17, 15, 0]]
  s += TAS.map(([x, y, a, b, r], i) => e(X + x + 1.5, y + 2.5, a, b, c(K.tasK), r) + e(X + x - .5, y - 1, a * .92, b * .88, c(i % 3 === 1 ? '#f7d3bd' : K.tas), r) + e(X + x - a * .3, y - b * .42, a * .36, b * .22, c(K.tasA), r - 14)).join('')
  // basamaklar
  s += [[0, 596, 74, 10], [-6, 610, 88, 10], [4, 625, 100, 10]].map(([x, y, a, b]) => e(X + x, y + 4, a, b, c(K.tasK)) + e(X + x, y, a * .985, b * .9, c(K.tas)) + e(X + x - a * .3, y - 2, a * .36, b * .32, c(K.tasA))).join('')
  // evin önü
  s += parca('turkuaz', c, 500, 598, 92, true) + parca('beyin', c, 566, 604, 40) + parca('mavi', c, 116, 602, 96, true) + parca('mor', c, 62, 604, 70) + `<g transform="translate(176 574) scale(.24)">${kabuk(c).replace(/hk/g, 'hk2')}</g>` + parca('yildiz', c, 424, 612, 26, false, 12)
  return s
}
// ── HEDİYELER ── viewBox 0 0 200 200, taban 196
function kabuk(c: Ink) {   // tarak kabuğu: yelpaze kaburgalar, dalgalı kenar
  const N = 7, A0 = Math.PI * 1.06, A1 = Math.PI * 1.94, P = (a: number, r: number): [number, number] => [100 + Math.cos(a) * 94 * r, 160 + Math.sin(a) * 138 * r]
  const yel = (r: number, dis: number) => { let d = `M88 176L${P(A0, r).map(n).join(' ')}`; for (let i = 0; i < N; i++) { const m = P(A0 + (A1 - A0) * (i + .5) / N, r + dis), q = P(A0 + (A1 - A0) * (i + 1) / N, r); d += `Q${n(m[0])} ${n(m[1])} ${n(q[0])} ${n(q[1])}` } return d + 'L112 176Z' }
  let s = p('M66 158C60 166 62 184 70 190C88 196 112 196 130 190C138 184 140 166 134 158Z', c(K.turKK)) + p('M66 158C62 166 64 178 70 184C88 190 112 190 130 184C134 178 136 166 134 158Z', c(K.turK)) + p('M70 164C70 170 72 176 76 178L92 180L92 162Z', c(K.turA))
  let ic = p(yel(1, .16), c(K.tur))
  for (let i = 0; i < N; i++) { const q = (u: number, r: number) => P(A0 + (A1 - A0) * (i + u) / N, r).map(n).join(' '); ic += p(`M100 178L${q(.12, 1.2)}L${q(.66, 1.2)}Z`, c(i > 4 ? '#f1c18c' : K.turA)) + p(`M100 178L${q(.94, 1.2)}L${q(1.06, 1.2)}Z`, c(K.turK)) }
  ic += p('M60 200C56 150 80 126 100 126C120 126 144 150 140 200Z', c(K.pemK), ' opacity=".5"') + p('M150 20C190 60 190 130 120 180L210 180L210 20Z', c(K.turK), ' opacity=".35"')
  ic += [[.72, .05], [.44, .035]].map(([r, g]) => { const l = Array.from({ length: 25 }, (_, i) => P(A0 + (A1 - A0) * i / 24, r).map(n).join(' ')), m = Array.from({ length: 25 }, (_, i) => P(A1 - (A1 - A0) * i / 24, r - g).map(n).join(' ')); return p(`M${l.join('L')}L${m.join('L')}Z`, c(K.pem), ' opacity=".7"') }).join('')
  s += p(yel(1.02, .17), c(K.turKK), ' transform="translate(0 5)"') + kirp('hk', yel(1, .16), ic) + e(58, 82, 7, 15, c(K.kremA), 32) + e(46, 110, 4, 7, c(K.kremA), 24)
  return s
}
function kalamar(c: Ink) {   // şapkalı, kısa kollu, gülen kalamar
  const g1 = '#de8991', g2 = '#c8646f', g3 = '#f0b4b5', kol = (x: number, y: number, k: number, b: number, col: string) => p(`M${x - 8} ${y}C${x - 10 + k * .3} ${y + 22} ${x + k * .7 - 8} ${y + 30} ${x + k - 4} ${y + b}C${x + k + 2} ${y + b + 8} ${x + k + 11} ${y + b + 4} ${x + k + 9} ${y + b - 5}C${x + k * .8 + 9} ${y + 24} ${x + 8 + k * .2} ${y + 18} ${x + 8} ${y}Z`, c(col))
  let s = ''
  // iki uzun kol, ucu yassı
  s += p('M74 128C52 132 34 122 28 96C24 84 14 78 12 64C12 52 24 48 30 58C36 68 34 78 37 90C42 108 56 114 76 112Z', c(g2)) + p('M126 128C148 132 166 122 172 96C176 84 186 78 188 64C188 52 176 48 170 58C164 68 166 78 163 90C158 108 144 114 124 112Z', c(g2)) + e(21, 62, 3, 5, c(g3), -14) + e(179, 62, 3, 5, c(g3), 14)
  s += kol(74, 138, -18, 38, g2) + kol(126, 138, 18, 38, g2) + kol(100, 142, -2, 46, g2) + kol(86, 140, -10, 44, g1) + kol(114, 140, 10, 44, g1)
  // yüzgeçler + şapka
  s += p('M70 62C46 60 36 44 42 30C58 28 76 30 86 40Z', c(g2)) + p('M130 62C154 60 164 44 158 30C142 28 124 30 114 40Z', c(g2)) + p('M70 54C56 52 48 44 48 36C60 34 72 36 80 42Z', c(g3)) + p('M130 54C144 52 152 44 152 36C140 34 128 36 120 42Z', c(g3))
  const S = 'M100 4C124 24 140 62 140 104C140 134 124 152 100 152C76 152 60 134 60 104C60 62 76 24 100 4Z'
  s += p(S, c(g1)) + kirp('hs', S, p('M112 0C136 50 134 120 104 156L150 156L150 0Z', c(g2), ' opacity=".55"') + p('M56 138C80 154 120 154 144 138L144 160L56 160Z', c(g2), ' opacity=".6"') + e(100, 72, 9, 6, c(g3)) + e(114, 56, 5, 4, c(g3)) + e(98, 48, 4, 3, c(g3)) + e(122, 78, 4.5, 3.5, c(g3))) + e(80, 54, 5, 15, c('#fbdcd8'), 14) + e(74, 78, 3, 5, c('#fbdcd8'), 8)
  // yüz
  s += e(82, 108, 6.5, 7.5, '#092238') + e(118, 108, 6.5, 7.5, '#092238') + e(84.4, 105, 2.3, 2.6, '#fff') + e(120.4, 105, 2.3, 2.6, '#fff') + e(70, 120, 6, 4, c('#c8646f')) + e(130, 120, 6, 4, c('#c8646f')) + `<path d="M92 118Q100 127 108 118" fill="none" stroke="#092238" stroke-width="3.4" stroke-linecap="round"/>`
  return s
}
const balon = (x: number, y: number, r: number, c: Ink) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c('#a9dfe3')}" opacity=".78"/><path d="M${x - r * .92} ${y + r * .18}A${r * .94} ${r * .94} 0 0 0 ${x + r * .92} ${y + r * .18}A${r} ${r * .72} 0 0 1 ${x - r * .92} ${y + r * .18}Z" fill="${c('#dcf3f4')}" opacity=".8"/>` + e(x - r * .3, y - r * .38, r * .3, r * .24, '#fff', -24) + e(x + r * .2, y - r * .58, r * .13, r * .11, '#fff') + e(x + r * .42, y - r * .3, r * .15, r * .09, '#fff', 14)
export function hediye(ad: string, c: Ink): string | null {
  if (ad === 'fish') { const q = hepsi.turuncu, k = 192 / q.w; return `<g transform="translate(4 ${n(100 - q.h * k / 2)}) scale(${k.toFixed(3)})">${q.s.map(([f, d]) => p(d, c(f))).join('')}</g>` }
  if (ad === 'squid') return kalamar(c)
  if (ad === 'shell') return kabuk(c)
  if (ad === 'coral') return p('M30 186C34 166 60 158 100 160C142 158 168 168 172 186C168 200 34 200 30 186Z', c('#c99a6a')) + p('M34 182C40 166 64 160 100 162C132 160 150 166 156 176C130 186 70 190 34 182Z', c('#e6bd88')) + parca('mavi', c, 102, 176, 168) + e(66, 176, 9, 4, c('#f5d9ac'), -8)
  if (ad === 'bubbles') return balon(128, 66, 58, c) + balon(44, 104, 34, c) + balon(106, 158, 32, c)
  return null
}
// ── İÇ ── viewBox 0 0 1064 800; tarak kabuğunun içi
export const IC = { w: 1064, h: 800 }
const raf = (x0: number, x1: number, y: number, c: Ink) => [x0 + 34, x1 - 34].map(x => p(`M${x - 13} ${y + 12}L${x + 13} ${y + 12}C${x + 13} ${y + 36} ${x + 5} ${y + 46} ${x} ${y + 48}C${x - 5} ${y + 46} ${x - 13} ${y + 36} ${x - 13} ${y + 12}Z`, c(K.pemK)) + p(`M${x - 8} ${y + 12}L${x - 1} ${y + 12}L${x - 2} ${y + 40}C${x - 6} ${y + 34} ${x - 8} ${y + 26} ${x - 8} ${y + 12}Z`, c(K.pemA))).join('') + p(`M${x0} ${y + 4}C${x0} ${y - 5} ${x0 + 12} ${y - 5} ${x0 + 24} ${y - 4}L${x1 - 24} ${y - 5}C${x1 - 8} ${y - 6} ${x1} ${y - 4} ${x1} ${y + 4}C${x1 - 2} ${y + 16} ${x1 - 14} ${y + 18} ${x1 - 30} ${y + 17}L${x0 + 26} ${y + 18}C${x0 + 10} ${y + 18} ${x0} ${y + 14} ${x0} ${y + 4}Z`, c(K.tahK)) + p(`M${x0 + 3} ${y + 1}C${x0 + 6} ${y - 5} ${x0 + 16} ${y - 4} ${x0 + 26} ${y - 4}L${x1 - 26} ${y - 5}C${x1 - 12} ${y - 6} ${x1 - 4} ${y - 4} ${x1 - 3} ${y + 1}C${x1 - 60} ${y + 7} ${x0 + 60} ${y + 7} ${x0 + 3} ${y + 1}Z`, c(K.tahA))
const lomboz = (id: string, x: number, y: number, r: number, c: Ink, deniz: Ink, ic: string) => e(x + 4, y + 7, r * 1.02, r * 1.02, c(K.kremKK)) + e(x, y, r, r, c(K.pemK)) + e(x - 2, y - 3, r * .95, r * .95, c(K.pem)) + p(`M${n(x - r * .86)} ${n(y - r * .24)}C${n(x - r * .7)} ${n(y - r * .8)} ${n(x - r * .1)} ${n(y - r)} ${n(x + r * .34)} ${n(y - r * .84)}C${n(x - r * .1)} ${n(y - r * .82)} ${n(x - r * .62)} ${n(y - r * .6)} ${n(x - r * .86)} ${n(y - r * .24)}Z`, c(K.pemA)) + e(x, y, r * .8, r * .8, c(K.pemKK)) + kirp(id, `M${x - r * .75} ${y}A${r * .75} ${r * .75} 0 1 0 ${x + r * .75} ${y}A${r * .75} ${r * .75} 0 1 0 ${x - r * .75} ${y}Z`, `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="${deniz('#2391a5')}"/>` + ic + p(`M${n(x - r * .62)} ${n(y + r * .2)}L${n(x + r * .1)} ${n(y - r * .8)}L${n(x + r * .34)} ${n(y - r * .8)}L${n(x - r * .46)} ${n(y + r * .44)}Z`, deniz('#8fd0d8'), ' opacity=".35"'))
export function evIc(gece: boolean, deniz: Ink): string {
  // içerisi inci lambasıyla aydınlık: gece az ve sıcak kararır
  const c: Ink = f => gece ? '#' + [1, 3, 5].map((i, q) => Math.round(parseInt(f.substr(i, 2), 16) * [.84, .72, .7][q]).toString(16).padStart(2, '0')).join('') : f
  // dış kenar: üstü yelpaze dişli, altı düz oturan tarak
  const M = 11, X = (a: number, r: number) => 532 + Math.cos(a) * r * 500, Y = (a: number, r: number) => 470 + Math.sin(a) * r * 428
  const kenar = (r: number, dis: number) => { const a0 = Math.PI * 1.02, a1 = Math.PI * 1.98; let d = `M${n(X(a0, r))} ${n(Y(a0, r))}`; for (let i = 0; i < M; i++) { const b = a0 + (a1 - a0) * (i + 1) / M, m = a0 + (a1 - a0) * (i + .5) / M, q = r + dis; d += `Q${n(X(m, q))} ${n(Y(m, q))} ${n(X(b, r))} ${n(Y(b, r))}` } const h = r; return d + `C${n(532 + 512 * h)} ${n(470 + 180 * h)} ${n(532 + 430 * h)} ${n(470 + 262 * h)} ${n(532 + 290 * h)} ${n(470 + 290 * h)}C${n(532 + 150 * h)} ${n(470 + 312 * h)} ${n(532 - 150 * h)} ${n(470 + 312 * h)} ${n(532 - 290 * h)} ${n(470 + 290 * h)}C${n(532 - 430 * h)} ${n(470 + 262 * h)} ${n(532 - 512 * h)} ${n(470 + 180 * h)} ${n(X(a0, r))} ${n(Y(a0, r))}Z` }
  let s = p(kenar(1, .085), c(K.pemKK)) + p(kenar(.985, .083), c(K.pem)) + p(kenar(.945, .08), c(K.pemA)) + p(kenar(.92, .078), c(K.kremKK))
  const D = kenar(.905, .076)
  // duvar: yelpaze kaburgalar
  let w = p(D, c('#fbe3d0'))
  for (let i = 0; i < M; i++) { const a0 = Math.PI * 1.02, a1 = Math.PI * 1.98, b = a0 + (a1 - a0) * (i + .0) / M, m = a0 + (a1 - a0) * (i + .42) / M; w += p(`M532 900L${n(X(b, 1.2))} ${n(Y(b, 1.2))}L${n(X(m, 1.2))} ${n(Y(m, 1.2))}Z`, c('#f8d5c0')) }
  w += p(`M0 0L1064 0L1064 800L900 800C1000 560 980 300 820 120C640 60 420 60 240 124C90 300 70 560 170 800L0 800Z`, c('#eab49c'), ' opacity=".45"')
  w += e(420, 128, 38, 9, c('#fff4ea'), -12) + e(478, 116, 11, 5, c('#fff4ea'), -8)
  // zemin: kum
  w += p('M0 612C180 566 330 556 532 556C740 556 890 566 1064 612L1064 820L0 820Z', c('#f1bf86')) + p('M0 612C180 566 330 556 532 556C740 556 890 566 1064 612L1064 626C880 584 740 572 532 572C330 572 180 582 0 626Z', c('#fadcab')) + [[240, 640, 46, 8], [820, 656, 58, 9], [560, 744, 70, 9], [330, 720, 26, 6], [716, 604, 34, 6]].map(([x, y, a, b]) => e(x, y, a, b, c('#e5a566'))).join('')
  // halı
  w += e(532, 676, 236, 56, c('#0b7f8c')) + e(532, 671, 234, 54, c('#1fa5ae')) + e(532, 671, 196, 43, c('#fbe3c4')) + e(532, 671, 178, 38, c(K.pem)) + e(532, 671, 120, 25, c('#fbe3c4')) + e(532, 671, 98, 19, c('#3ab5bb')) + Array.from({ length: 26 }, (_, i) => { const a = i / 26 * 6.283; return e(532 + Math.cos(a) * 215, 671 + Math.sin(a) * 48.5, 5, 3, c('#fbe3c4')) }).join('')
  // lombozlar: dışarıda deniz
  w += lomboz('l1', 262, 282, 84, c, deniz, parca('uzun', deniz, 230, 364, 108) + parca('mor', deniz, 298, 358, 56) + parca('sari', deniz, 280, 280, 38)) + lomboz('l2', 772, 214, 52, c, deniz, parca('uzun', deniz, 790, 268, 78, true))
  // raflar
  w += raf(120, 366, 478, c) + raf(716, 950, 374, c) + raf(742, 968, 496, c)
  // köşeler: boru mercan ve incili istiridye
  w += e(150, 668, 74, 12, c('#e5a566')) + parca('boru', c, 146, 672, 128, true) + e(906, 690, 92, 14, c('#e5a566')) + parca('inci', c, 900, 696, 136) + parca('yildiz', c, 700, 734, 34, false, 10)
  s += kirp('io', D, w)
  // inci lambası
  s += `<g class="ke-lamba" style="transform-origin:532px 78px">` + (gece ? `<circle cx="532" cy="176" r="150" fill="#fec24a" opacity=".12"/><circle cx="532" cy="176" r="80" fill="#fec24a" opacity=".2"/>` : '') + `<rect x="529" y="70" width="6" height="62" rx="3" fill="${c(K.tahK)}"/>` + p('M470 168C474 138 498 124 532 124C566 124 590 138 594 168C584 178 574 178 566 168C558 178 542 178 532 168C522 178 506 178 498 168C490 178 480 178 470 168Z', c(K.pemK)) + p('M484 160C490 142 508 132 526 131C512 142 506 154 504 166C496 170 488 168 484 160Z', c(K.pemA)) + p('M538 131C548 142 552 154 552 168L540 168C534 156 532 142 530 131Z', c(K.pem)) + e(532, 186, 27, 27, gece ? '#f8b94a' : c(K.turA)) + e(531, 184, 24, 24, gece ? '#ffe7a6' : '#fff3df') + e(522, 175, 8, 6, '#fff', -28) + '</g>'
  return s
}
export const KE_CSS = `
.ke-ot{animation:keOt 6s ease-in-out infinite}.ke-ot.b{animation-duration:7.4s;animation-delay:-3s}
@keyframes keOt{0%,100%{transform:skewX(-2.2deg)}50%{transform:skewX(2.6deg)}}
.ke-kapi{transition:transform .4s ease-in}.ke-acik .ke-kapi{transform:scaleX(.16) skewY(-4deg)}
.ke-lamba{animation:keLa 5.6s ease-in-out infinite}@keyframes keLa{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
@media (prefers-reduced-motion:reduce){.ke-ot,.ke-lamba{animation:none}}
`

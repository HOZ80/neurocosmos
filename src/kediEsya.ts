// ÖMÜR'ÜN HEDİYELERİ (24 Aralık): Luna'nın ağaç evindeki 8 eşya. Kontursuz düz şekil, koyu-açık iki
// ton, ışık lekeleri; renkler yalnız mantarlı orman serisinden. Hepsi elle çizildi.
// Çizim alanı 200 × 200; eşya y = 196 çizgisine oturur.
const n = (v: number) => +v.toFixed(1)
const p = (d: string, f: string, x = '') => `<path d="${d}" fill="${f}"${x}/>`
const e = (x: number, y: number, rx: number, ry: number, f: string, r = 0, o = 1) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}"${r ? ` transform="rotate(${r} ${n(x)} ${n(y)})"` : ''}${o < 1 ? ` opacity="${o}"` : ''}/>`
const ip = (d: string, f: string, w: number, x = '') => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${x}/>`
const kirp = (id: string, d: string, ic: string) => `<clipPath id="ke-${id}"><path d="${d}"/></clipPath><g clip-path="url(#ke-${id})">${ic}</g>`
const daire = (x: number, y: number, rx: number, ry = rx) => `M${x - rx} ${y}A${rx} ${ry} 0 1 0 ${x + rx} ${y}A${rx} ${ry} 0 1 0 ${x - rx} ${y}Z`
const K = {
  kir: '#f26438', kirA: '#f69471', kirK: '#ca4929', sar: '#fec031', sarA: '#ffdea1', sarK: '#f89b2c',
  krem: '#ffe5b4', kremK: '#eec17f', kum: '#d2a56c', kumK: '#b78b57', kah: '#7c5238', kahA: '#ab6a47', kahK: '#572f1a',
  tur: '#67c2c8', turA: '#b2e0e5', turK: '#2da59b', turKK: '#078472', buz: '#c6e8ea', yes: '#82a568', yesA: '#b1d397', yesK: '#65904d', goz: '#2c1308',
}

function yumak() {
  const top = daire(94, 112, 80), S = (r: number, w: number, c: string, a: number, l: number[]) => l.map(k => `<ellipse cx="94" cy="112" rx="${k}" ry="${r}" fill="none" stroke="${c}" stroke-width="${w}" transform="rotate(${a} 94 112)"/>`).join('')
  let s = ip('M120 186C150 198 182 194 184 176C185 162 168 160 166 171C164 182 180 190 194 183', K.kirK, 8) + ip('M120 184C150 195 181 191 182 175C183 164 169 163 168 171', K.kir, 6)
  let ic = p(top, K.kir) + S(84, 5, K.kirK, 38, [16, 34, 51, 66]) + S(84, 3.2, K.kirA, 38, [25, 43, 59])
  // üstten çapraz sarılmış bant
  ic += kirp('yb', 'M4 60C60 44 120 74 184 150L184 206C120 140 60 104 4 116Z', p(top, K.kir) + [0, 13, 26, 39, 52].map(d => ip(`M2 ${62 + d}C60 ${46 + d} 122 ${78 + d} 186 ${156 + d}`, K.kirK, 4.6) + ip(`M2 ${68 + d}C60 ${52 + d} 122 ${84 + d} 186 ${162 + d}`, K.kirA, 3)).join(''))
  ic += p('M150 40C186 84 186 150 136 196L200 196L200 40Z', K.kirK, ' opacity=".38"') + p('M20 160C60 196 130 200 172 150L172 204L20 204Z', K.kirK, ' opacity=".32"')
  return s + kirp('y', top, ic) + e(60, 62, 17, 8, '#fff', -38, .55) + e(42, 84, 5, 7, '#fff', 20, .5)
}
function fare() {
  const g = 'M10 160C14 136 48 100 98 98C146 96 176 128 176 166C176 186 166 195 144 195L46 195C24 195 6 184 10 160Z'
  let s = ip('M168 178C194 178 200 150 184 140C170 132 160 146 170 154C180 162 196 142 188 116', K.kirK, 8) + ip('M168 176C192 176 197 150 183 142C171 135 163 147 171 153', K.kir, 5)
  s += e(108, 92, 25, 27, K.turK, 16) + e(107, 94, 17, 19, K.kirK, 16)                      // arkadaki kulak
  s += p(g, K.tur) + kirp('f', g, p('M4 172C50 190 130 188 180 150L180 200L4 200Z', K.turK, ' opacity=".6"') + p('M126 88C122 120 124 160 134 200', 'none') + ip('M132 92C122 122 122 164 132 200', K.turKK, 4, ' stroke-dasharray="7 8" opacity=".7"') + e(156, 146, 7, 6, K.turA) + e(148, 124, 5, 4, K.turA) + e(160, 168, 5, 4, K.turA))
  s += e(76, 96, 29, 31, K.turK, -10) + e(75, 95, 27, 29, K.turA, -10) + e(76, 99, 18, 20, K.kirA, -10) + e(70, 90, 6, 4, '#fff', -30, .55)
  s += e(96, 116, 13, 5, '#fff', 12, .45) + e(44, 150, 7.5, 8.5, K.goz) + e(46.5, 146.5, 2.7, 3, '#fff') + e(60, 176, 8, 5, K.kirA, 0, .85) + e(13, 158, 10, 8.5, K.kir) + e(10, 155, 3, 2.2, '#fff', -20, .7)
  s += ip('M18 170C24 177 33 177 38 171', K.goz, 3.4) + ip('M50 162L74 156M52 168L76 170', K.turA, 2.8)
  return s
}
function minder() {
  const g = 'M20 84C16 70 28 62 42 68C80 76 122 76 158 68C172 62 184 70 180 84C174 112 174 146 181 176C185 191 173 198 159 192C122 185 80 185 41 192C27 198 15 191 19 176C26 146 26 112 20 84Z'
  const pus = (x: number, y: number, a: number) => `<g transform="translate(${x} ${y}) rotate(${a})">${p('M-5 0L-12 22C-6 27 6 27 12 22L5 0Z', K.kirK)}${p('M-4 0L-8 20L-1 22L1 0Z', K.kir)}${p('M3 0L5 21L9 20L4 0Z', K.kir)}${e(0, 0, 8, 6.5, K.kir)}</g>`
  let s = pus(22, 74, 128) + pus(178, 74, -128) + pus(22, 184, 62) + pus(178, 184, -62)
  s += p(g, K.sar) + kirp('m', g, p('M150 60C176 110 168 170 130 200L200 200L200 60Z', K.sarK, ' opacity=".45"') + p('M10 168C70 184 140 182 192 158L192 204L10 204Z', K.sarK, ' opacity=".55"')
    + [[56, 100], [146, 100], [56, 160], [146, 160], [100, 88], [100, 174]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.8)">${e(0, 5, 8, 6.5, K.krem)}${e(-9, -3, 3.4, 4.4, K.krem, -24)}${e(-3, -8, 3.4, 4.6, K.krem)}${e(4, -8, 3.4, 4.6, K.krem)}${e(10, -3, 3.4, 4.4, K.krem, 24)}</g>`).join(''))
  s += [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => p(`M${100 + a * 4} ${130 + b * 3}C${100 + a * 16} ${130 + b * 8} ${100 + a * 24} ${130 + b * 14} ${100 + a * 32} ${130 + b * 24}C${100 + a * 20} ${130 + b * 18} ${100 + a * 10} ${130 + b * 12} ${100 + a * 4} ${130 + b * 3}Z`, K.sarK)).join('')
  s += e(100, 132, 12, 10, K.kirK) + e(100, 130, 12, 10, K.kir) + e(96, 127, 4, 2.6, '#fff', -20, .7) + e(48, 80, 15, 4.5, '#fff', 8, .5) + e(34, 98, 4, 10, '#fff', 4, .42)
  return s
}
function mama() {
  let s = e(100, 114, 84, 22, K.turKK) + e(100, 117, 74, 17, K.kahK)
  const tane: [number, number, number][] = [[44, 108, 0], [70, 98, 1], [98, 92, 0], [128, 97, 1], [156, 108, 0], [58, 114, 1], [84, 108, 0], [112, 107, 1], [140, 113, 0], [72, 121, 0], [100, 120, 1], [126, 122, 0]]
  s += p('M34 118C42 84 158 84 166 118C150 134 50 134 34 118Z', K.kah) + tane.map(([x, y, k], i) => e(x, y + 2, 13, 9.5, K.kahK, i * 37 % 50 - 25) + e(x, y, 12.5, 9, k ? K.kahA : K.kumK, i * 37 % 50 - 25) + e(x - 3, y - 3, 4, 2, K.kremK, -15, .8)).join('')
  const on = 'M16 116C24 142 176 142 184 116L194 184C195 193 188 196 180 196L20 196C12 196 5 193 6 184Z'
  s += p(on, K.tur) + kirp('b', on, p('M150 100C166 140 160 180 140 200L200 200L200 100Z', K.turK, ' opacity=".55"') + p('M0 180C60 190 140 190 200 178L200 200L0 200Z', K.turK, ' opacity=".8"'))
  s += ip('M17 117C28 143 172 143 183 117', K.turA, 7) + ip('M30 160C28 168 27 172 26 180', '#fff', 6, ' opacity=".5"')
  s += e(100, 176, 15, 11.5, K.krem) + e(80, 164, 6, 8, K.krem, -26) + e(92, 155, 6, 8.4, K.krem, -8) + e(108, 155, 6, 8.4, K.krem, 8) + e(120, 164, 6, 8, K.krem, 26)
  return s
}
function direk() {
  const y0 = 54, y1 = 176
  let s = e(100, 184, 76, 12, K.kahK) + e(100, 179, 76, 12, K.kah) + e(84, 176, 34, 4.5, K.kahA)
  const g = `M78 ${y0}L122 ${y0}L122 ${y1}C112 182 88 182 78 ${y1}Z`
  let ic = p(g, K.kremK); for (let y = y0 - 4; y < 190; y += 10.5) ic += p(`M74 ${n(y)}C88 ${n(y + 8)} 112 ${n(y + 8)} 126 ${n(y)}L126 ${n(y + 3.6)}C112 ${n(y + 11.6)} 88 ${n(y + 11.6)} 74 ${n(y + 3.6)}Z`, K.kumK)
  ic += p(`M108 40L126 40L126 190L108 190Z`, K.kumK, ' opacity=".42"') + p(`M84 40L91 40L91 190L84 190Z`, '#fff', ' opacity=".28"')
  s += kirp('d', g, ic) + ip('M90 104L98 126M99 100L107 124M108 104L113 120', K.kahA, 3)
  // üstteki yumuşak oturak
  s += p('M40 38C40 22 160 22 160 38L160 50C160 64 40 64 40 50Z', K.kirK) + p('M40 34C40 16 160 16 160 34L160 42C160 56 40 56 40 42Z', K.kir) + e(100, 30, 56, 13, K.kirA) + e(74, 26, 18, 4, '#fff', -4, .5)
  // sallanan top
  s += ip('M150 50C151 70 152 80 152 92', K.kahA, 3.4) + e(152, 107, 17, 17, K.turK) + e(150, 105, 15.5, 15.5, K.tur) + ip('M137 108C145 114 157 114 166 106', K.turA, 4) + e(144, 98, 5, 3.4, '#fff', -30, .7)
  return s
}
function tasma() {
  let s = p(daire(100, 88, 88, 54) + daire(100, 84, 70, 38), K.kirK, ' fill-rule="evenodd"')
  s += p('M12 82C12 52 52 34 100 34C148 34 188 52 188 82C184 60 146 47 100 47C54 47 16 60 12 82Z', K.kir)
  const b = 'M12 82C16 112 54 128 100 128C146 128 184 112 188 82L188 106C186 136 146 154 100 154C54 154 14 136 12 106Z'
  s += p(b, K.kir) + kirp('t', b, p('M140 80L200 60L200 160L120 160C140 140 146 110 140 80Z', K.kirK, ' opacity=".4"') + ip('M10 100C18 130 56 145 100 145C144 145 182 130 190 100', K.kirA, 4, ' stroke-dasharray="8 8"'))
  s += [[32, 113], [58, 130], [142, 130], [168, 113]].map(([x, y]) => e(x, y + 1.5, 7, 7, K.sarK) + e(x, y, 6.5, 6.5, K.sar) + e(x - 2, y - 2, 2.2, 1.6, '#fff', 0, .8)).join('')
  s += ip('M20 92C24 102 30 108 38 113', '#fff', 5, ' opacity=".42"')
  // zil
  const z = daire(100, 162, 34)
  s += p(daire(100, 132, 11) + daire(100, 132, 5), K.sarK, ' fill-rule="evenodd"') + p(z, K.sar) + kirp('z', z, p('M118 124C136 150 130 182 100 198L140 198L140 124Z', K.sarK) + p('M62 158C80 168 120 168 138 158L138 165C120 175 80 175 62 165Z', K.sarK)) + e(100, 180, 6.5, 6.5, K.kahK) + p('M97.5 182L102.500 182L102.500 196L97.5 196Z', K.kahK) + e(84, 146, 9, 6, '#fff', -35, .75)
  return s
}
function yatak() {
  const dis = 'M8 146C8 112 48 98 100 98C152 98 192 112 192 146L188 172C184 190 148 196 100 196C52 196 16 190 12 172Z'
  let s = p('M30 122C24 98 28 76 36 66C50 72 66 88 72 104Z', K.kirA) + p('M38 110C35 96 36 84 40 78C48 83 56 92 60 102Z', K.krem) + p('M170 122C176 98 172 76 164 66C150 72 134 88 128 104Z', K.kir) + p('M162 110C165 96 164 84 160 78C152 83 144 92 140 102Z', K.kremK)
  s += p(dis, K.kirA) + kirp('yt', dis, p('M150 90C176 130 166 180 130 200L200 200L200 90Z', K.kir, ' opacity=".5"') + p('M4 176C60 192 140 192 196 174L196 200L4 200Z', K.kir, ' opacity=".55"'))
  s += e(100, 132, 70, 25, K.kir) + e(100, 137, 68, 24, K.kremK) + p('M34 134C44 116 70 128 84 122C104 114 120 126 138 122C154 118 164 126 166 138C160 154 132 161 100 161C68 161 38 152 34 134Z', K.krem) + e(82, 136, 20, 6, '#fff', -4, .6)
  s += ip('M20 156C40 180 160 180 180 156', K.krem, 5, ' stroke-dasharray="2 13"')
  s += `<g transform="translate(100 178) scale(.82)">${e(0, 5, 9, 7, K.krem)}${e(-10, -3, 3.8, 5, K.krem, -24)}${e(-3.500, -8, 3.8, 5.2, K.krem)}${e(4, -8, 3.8, 5.2, K.krem)}${e(10.500, -3, 3.8, 5, K.krem, 24)}</g>` + ip('M22 138C20 146 20 152 22 160', '#fff', 5, ' opacity=".45"')
  return s
}
function balik() {
  const g = 'M8 138C22 100 62 78 104 84C134 88 152 106 160 126C162 134 162 142 160 150C150 176 124 194 92 194C54 194 20 172 8 138Z'
  let s = p('M146 138C160 112 182 92 194 96C200 102 188 122 186 138C188 154 200 174 194 182C182 186 160 164 146 138Z', K.turK) + p('M152 136C164 114 182 98 191 99C195 104 182 122 180 136Z', K.tur) + ip('M164 128L182 110M166 146L182 164', K.turA, 4)
  s += p('M66 88C74 64 104 54 124 64C130 70 126 82 122 92Z', K.turK) + p('M72 86C80 68 102 60 116 66C120 72 112 80 108 88Z', K.tur)
  s += p(g, K.sar) + kirp('bl', g, p('M92 70C104 104 104 164 88 204L116 204C132 160 132 110 120 70Z', K.kir) + p('M136 70C146 110 146 160 132 204L168 204L168 70Z', K.kir) + p('M0 158C50 190 120 186 170 140L170 204L0 204Z', K.sarK, ' opacity=".6"')
    + ip('M91 72C103 106 103 164 87 204M121 72C133 112 133 160 117 204', K.krem, 3.4, ' stroke-dasharray="7 7"') + ip('M58 100C68 122 68 152 58 176', K.sarK, 4.500))
  s += p('M72 146C88 140 104 148 106 162C96 174 80 172 70 162C74 158 74 152 72 146Z', K.turK) + p('M74 146C88 142 100 148 102 158C92 164 82 162 74 156Z', K.tur)
  s += e(38, 128, 12.500, 12.500, K.krem) + e(38, 128, 9, 9, K.goz) + e(35, 124.500, 3, 3, '#fff') + ip('M12 146C20 154 28 156 36 152', K.goz, 3.6) + e(50, 150, 7, 4.500, K.kir, 0, .55) + e(62, 98, 17, 5.500, '#fff', -20, .55)
  return s
}

// tablodaki "gorsel" adı → çizim (yoksa null: eski resim)
const ESYA: Record<string, () => string> = { yarn: yumak, mouse: fare, cushion: minder, bowl: mama, post: direk, bell: tasma, bed: yatak, fish: balik }
// çizimin üstündeki boşluk: dokunma alanı eşyanın kendisi kadar olsun (yatak balığın üstünü kapatmasın)
export const ESYA_TEPE: Record<string, number> = { yarn: 28, mouse: 60, cushion: 54, bowl: 82, post: 14, bell: 30, bed: 62, fish: 54 }
export const kediEsya = (ad: string): string | null => ESYA[ad]?.() ?? null
// odadaki doğal yeri: [% x (orta), % y (oturduğu çizgi), % genişlik, öndeyse 1]; yuva odası çiziminin birimiyle
export const ESYA_YERI: Record<string, [number, number, number, number?]> = {
  yarn: [43.4, 46.4, 6.4], bell: [74.4, 34.7, 6.2], cushion: [71.6, 48.8, 7.2], fish: [75, 62, 6.6],
  post: [38.2, 79.4, 13], bed: [72.6, 81.4, 13], bowl: [32.4, 85.6, 7.4, 1], mouse: [60.6, 87.2, 7.6, 1],
}

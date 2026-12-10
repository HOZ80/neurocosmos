// Konuşma balonlarının görünümü. Hem Kitaplık okuyucusu hem Sahne kartı
// aynı kuralları kullanır; tek yerde durur, iki kopya tutulmaz.
// Kullanan ekran şu üç değişkeni tanımlamalıdır: --head (başlık yazı tipi),
// --ac (vurgulanmış/okunmuş kelime rengi), --sun (okunan kelimenin zemini).
export const BALLOON_CSS = `
/* Konuşma balonları: resmin üstünde ayrı katman */
.rd-bls-wrap{position:absolute;inset:0;z-index:2;pointer-events:none}
.rd-bls{position:absolute;container-type:inline-size}
.rd-bl{position:absolute;left:0;top:0;visibility:hidden;--tx:20px;--tr:20px;--ox:50%}
.rd-bl.show{visibility:visible}
.rd-bl .in{position:relative;transform-origin:var(--ox) 120%}
.rd-bl.t-sol-ust .in,.rd-bl.t-sag-ust .in{transform-origin:var(--ox) -20%}
.rd-bl .body{position:relative;width:max-content;max-width:62cqw;background:#fff;color:#24194D;border:2px solid #24194D;border-radius:1.4em;padding:.38em .95em .32em;font:700 clamp(11px,3.4cqw,21px)/1.15 var(--head);text-align:center;box-shadow:0 .2em 0 rgba(36,25,77,.22);transition:box-shadow .3s}
.rd-bl .tail{position:absolute;top:calc(100% - 4px);left:calc(var(--tx) - 7px);width:1.35em;height:1.2em;overflow:visible;z-index:1;font-size:clamp(11px,3.4cqw,21px)}
.rd-bl .tail path{fill:#fff;stroke:#24194D;stroke-width:2;stroke-linejoin:round}
.rd-bl .tail rect{fill:#fff}
.rd-bl.t-sag-alt .tail,.rd-bl.t-sag-ust .tail{left:auto;right:calc(var(--tr) - 7px)}
.rd-bl.t-sag-alt .tail{transform:scaleX(-1)}
.rd-bl.t-sol-ust .tail,.rd-bl.t-sag-ust .tail{top:auto;bottom:calc(100% - 4px)}
.rd-bl.t-sol-ust .tail{transform:scaleY(-1)}
.rd-bl.t-sag-ust .tail{transform:scale(-1,-1)}
.rd-bl .w{display:inline-block;border-radius:.3em;transition:color .25s,background .2s,transform .2s}
.rd-bl .w.done{color:var(--ac)}
.rd-bl .w.on{background:var(--sun);color:#24194D;transform:translateY(-.12em) scale(1.06);box-shadow:0 .14em 0 #E3B11E}
.rd-bl.cur .body{box-shadow:0 0 0 .3em rgba(139,108,255,.35),0 .2em 0 rgba(36,25,77,.22)}
.rd-bl .puff{position:absolute;inset:0;pointer-events:none}
.rd-bl .puff i{position:absolute;left:50%;top:50%;width:.42em;height:.42em;margin:-.21em;border-radius:50%;background:#fff;border:2px solid #24194D;opacity:0;font-size:clamp(11px,3.4cqw,21px)}
.rd-bl.show .in{animation:rd-blpop .55s cubic-bezier(.3,1.7,.5,1) both,rd-blbob 3.2s ease-in-out .6s infinite}
.rd-bl.show.b2 .in{animation:rd-blpop .55s cubic-bezier(.3,1.7,.5,1) both,rd-blbob 3.7s ease-in-out .6s infinite}
.rd-bl.show .puff i{animation:rd-blpuff .6s ease-out both}
@keyframes rd-blpop{0%{transform:scale(0) rotate(-6deg);opacity:0}55%{opacity:1}100%{transform:scale(1) rotate(0);opacity:1}}
@keyframes rd-blbob{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-3.5%) rotate(-.8deg)}}
@keyframes rd-blpuff{0%{opacity:1;transform:translate(0,0) scale(.4)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1)}}
`

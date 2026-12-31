// The picture of each card on the first screen (js/start.js). Original art, drawn here.
// SWStartArt(id) -> an svg that fills its card. The subject sits in the middle 90 of 200 and above y = 72.
(function (root) {
  'use strict';
  const stops = c => c.map((k, i) => `<stop offset="${(i / (c.length - 1)).toFixed(2)}" stop-color="${k}"/>`).join('');
  const down = (id, ...c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(c)}</linearGradient>`;
  const fill = id => `<path fill="url(#${id})" d="M0 0h200v120H0z"/>`;
  const at = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;
  const cloud = (x, y, s, o) => at(x, y, s, `<path d="M-18 0a6 6 0 0 1 3-11 9 9 0 0 1 16-4 8 8 0 0 1 13 5 5 5 0 0 1 3 10z" fill="#fff" opacity="${o}"/>`);
  // a pyramid standing on y = 0: lit side, shaded side, courses of stone, a gold tip
  const pyramid = (x, y, w, h) => { const line = k => { const t = k / 6, l = -w * t, r = w * t, yy = -h * (1 - t); return `<path d="M${l.toFixed(1)} ${yy.toFixed(1)}H${(w * .28 * t).toFixed(1)}" stroke="#c98f3c" stroke-width=".9"/><path d="M${(w * .28 * t).toFixed(1)} ${yy.toFixed(1)}H${r.toFixed(1)}" stroke="#8a5a2a" stroke-width=".9"/>`; };
    return `<g transform="translate(${x} ${y})"><path d="M0 ${-h}L${-w} 0H${w}z" fill="#efc06a"/><path d="M0 ${-h}L${w * .28} 0H${w}z" fill="#b57b3c"/><g opacity=".6">${[1, 2, 3, 4, 5].map(line).join('')}</g><path d="M0 ${-h}L${-w * .13} ${-h * .87}H${w * .13}z" fill="#ffe9a8"/><path d="M0 ${-h}L${w * .036} ${-h * .87}H${w * .13}z" fill="#e0a93c"/></g>`; };
  const palm = (x, y, s) => at(x, y, s, `<path d="M-1.500 0c1-9 1-16 4-24l2 .6c-3 8-3 15-2.500 23.400z" fill="#7a5328"/><g fill="#3f8a4a"><path d="M3.500-24c-6-5-13-3-16 3 6-3 11-2 16-3zM3.500-24c-4-8-11-9-16-6 7 0 11 3 16 6zM3.500-24c5-6 13-5 16 1-6-2-11-1-16-1zM3.500-24c3-8 10-10 15-7-6 1-10 4-15 7z"/><path d="M3.500-24c-5 1-9 6-9 12 3-5 6-8 9-12zM3.500-24c5 1 9 6 9 11-3-5-6-7-9-11z" fill="#2f6f3c"/></g>`);
  // a temple front on y = 0, about 52 wide and 40 tall
  const temple = (x, y, s) => at(x, y, s, `<path d="M-29 0h58v-3.500h-58zM-26-3.500h52v-3.500h-52z" fill="#e9dcc0"/><path d="M8 0h21v-3.500H8zM8-3.500h18v-3.500H8z" fill="#c3b28e"/><path d="M-22-7h44v-18h-44z" fill="#5a4a5e"/><path d="M-6-7v-12a6 6 0 0 1 12 0v12z" fill="#ffcf6e"/>
    ${[-21, -13.500, 9.500, 17].map(k => `<path d="M${k}-7h4.500v-18h-4.500z" fill="#fbf1da"/><path d="M${k + 2.800}-7h1.700v-18h-1.700z" fill="#cdbb95"/>`).join('')}<path d="M-26-25h52v-4h-52z" fill="#fbf1da"/><path d="M-28-29L0-41l28 12z" fill="#e0633f"/><path d="M0-41l28 12H6z" fill="#b0442a"/><path d="M-18-30.500L0-38l18 7.500z" fill="#fbe7b8"/><circle cy="-32.600" r="2.200" fill="#d9a03a"/>`);
  // the lighthouse on its rock
  const light = (x, y, s) => at(x, y, s, `<path d="M-17 2c2-7 8-9 17-9s15 2 17 9z" fill="#6f6257"/><path d="M-10-6h20l-2-22H-8z" fill="#fbf1da"/><path d="M3-6h7l-2-22H3z" fill="#cdbb95"/><path d="M-10-29h20v3h-20z" fill="#d9a03a"/><path d="M-6-29H6l-1-14H-5z" fill="#fbf1da"/><path d="M2-29h4l-1-14H2z" fill="#cdbb95"/><path d="M-7-45H7v3H-7z" fill="#d9a03a"/><path d="M-3.500-45h7v-6h-7z" fill="#fff3c4"/><path d="M-5-51h10L0-58z" fill="#e0633f"/><g fill="#5a4a5e"><rect x="-1.500" y="-23" width="3" height="5" rx="1.500"/><rect x="-1.500" y="-38" width="3" height="5" rx="1.500"/><path d="M-3-6v-5a3 3 0 0 1 6 0v5z"/></g>`);

  // a leader, shoulders at y = 0, head about 34 tall; look = the face, the robe and what is worn on the head
  const eyes = `<path d="M-7.500-23.500c1.500-1.600 4-1.600 5.500-.4M2-23.900c1.500-1.200 4-1.200 5.500.4" fill="none" stroke="#3a241c" stroke-width="1.300" stroke-linecap="round"/><ellipse cx="-4.600" cy="-20.500" rx="1.500" ry="1.700" fill="#2a1a16"/><ellipse cx="4.600" cy="-20.500" rx="1.500" ry="1.700" fill="#2a1a16"/>`;
  const leader = (x, y, s, o) => at(x, y, s, `${o.back || ''}<path d="M-27 30c0-19 9-29 27-29s27 10 27 29v40h-54z" fill="${o.robe}"/><path d="M5 1.500C19 3 27 13 27 30v40H9V30C10 18 9 8 5 1.500z" fill="${o.robeDark}"/><path d="M-6.500-8h13V3c-3 5-10 5-13 0z" fill="${o.skinDark}"/>
    <path d="M-12-22c0-11 5-16 12-16s12 5 12 16c0 10-6 17-12 17s-12-7-12-17z" fill="${o.skin}"/><path d="M4-37.500c5 2 8 7 8 15.500 0 9-5 15.500-10 16.800C7-12 8-26 4-37.500z" fill="${o.skinDark}" opacity=".55"/>${eyes}<path d="M.3-20l1.900 5.500H-.8" fill="none" stroke="${o.skinDark}" stroke-width="1.300" stroke-linecap="round" stroke-linejoin="round"/><path d="M-3.200-10.800c2 1.300 4.400 1.300 6.400 0" fill="none" stroke="${o.lips || '#9c4a3c'}" stroke-width="1.600" stroke-linecap="round"/>${o.front}`);
  const leaves = [[-12.500, -26, -72], [-12, -31, -52], [-9, -35.500, -32], [-4.500, -38.300, -14]];
  const laurel = leaves.map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="2.300" ry="4.700" transform="rotate(${a + 50} ${x} ${y})" fill="#f3c74f"/><ellipse cx="${-x}" cy="${y}" rx="2.300" ry="4.700" transform="rotate(${-a - 50} ${-x} ${y})" fill="#d29a2c"/>`).join('');

  const SCENE = {
    // the lighthouse, the pyramids and the temple along the river
    base: i => `<defs>${down(i, '#3f86c9', '#8cc7e6', '#ffe3a6', '#ffc777')}${down(i + 'w', '#56b4d6', '#2b77ab')}</defs>${fill(i)}<circle cx="98" cy="26" r="30" fill="#fff2bd" opacity=".45"/><circle cx="98" cy="26" r="13" fill="#fff6d2"/>${cloud(34, 26, .8, .75)}${cloud(168, 20, .9, .7)}
      <path d="M0 62c40-8 160-8 200 0v58H0z" fill="#e2b565"/>${pyramid(124, 62, 27, 33)}${pyramid(96, 65, 38, 49)}
      <path d="M0 64c30-5 50 2 78 4 40 2 84-6 122-2v54H0z" fill="#d9a552"/><path d="M0 71c44-5 62 6 100 7 38 1 66-7 100-5v47H0z" fill="url(#${i}w)"/><path d="M0 71c44-5 62 6 100 7 38 1 66-7 100-5" fill="none" stroke="#f7dfa4" stroke-width="2"/>
      <g fill="none" stroke="#fff" stroke-width="1.300" stroke-linecap="round" opacity=".5"><path d="M20 82h18M66 88h14M128 86h20M160 94h18M34 100h22M100 104h24"/></g>
      ${light(48, 73, .95)}<path d="M52 24L0 10v20zM44 24" fill="#fff6c9" opacity=".5"/>${temple(152, 74, .92)}${palm(76, 74, .75)}${palm(181, 75, 1)}${palm(18, 74, .95)}
      <g transform="translate(103 90)"><path d="M-17-3h33c-2 6-6 8-11 8H-7c-5 0-9-3-10-8z" fill="#8a4d26"/><path d="M2-3h14c-2 6-6 8-11 8z" fill="#643416"/><path d="M-1-3v-24" stroke="#5a3a1e" stroke-width="1.700"/><path d="M1-26c10 4 12 13 11 20H1z" fill="#fbf1da"/><path d="M6-22.800C11-18 12.500-12 12-6H7.500c.6-6 .4-12-1.500-16.800z" fill="#e0633f"/><path d="M-3-24c-7 5-9 12-9 18h9z" fill="#ead9b4"/></g>`,
    // three leaders in the marble hall
    leaders: i => `<defs>${down(i, '#4a2450', '#8c3a4e', '#d9774a')}</defs>${fill(i)}
      ${[14, 58, 126, 170].map(x => `<path d="M${x} 0h16v120h-16z" fill="#d9c7b8" opacity=".5"/><path d="M${x + 10} 0h6v120h-6z" fill="#7a5a62" opacity=".5"/><path d="M${x + 4} 0v120M${x + 8} 0v120" stroke="#8d6d70" stroke-width=".9" opacity=".6"/>`).join('')}
      <circle cx="100" cy="38" r="37" fill="#ffd98a" opacity=".32"/><g stroke="#ffe3a3" stroke-width="2" stroke-linecap="round" opacity=".4"><path d="M100 0v-4M61 12l-7-6M139 12l7-6M54 38h-9M146 38h9"/></g>
      ${leader(58, 67, .98, { skin: '#c68c5e', skinDark: '#9a6440', robe: '#2f8a9c', robeDark: '#1f6474', lips: '#a8433c',
        back: '', front: '<path d="M-12.500-27L-17-56c10-6 24-6 34 0l-4.500 29c-7-5-18-5-25 0z" fill="#2c5f9e"/><path d="M5-60c4 .6 8 2 12 4l-4.500 29c-2-1.500-4.500-2.500-7-3z" fill="#1e4677"/><path d="M-13.600-33.500c8-5 19.200-5 27.200 0l-1.100 6.700c-7-5-18-5-25 0z" fill="#f3c74f"/><circle cy="-34" r="2.600" fill="#e0523f"/><path d="M-12-22l-1.500 9M12-22l1.500 9" stroke="#f3c74f" stroke-width="2" stroke-linecap="round"/><path d="M-13 4c7 7 19 7 26 0l3 5c-9 8-23 8-32 0z" fill="#f3c74f"/><path d="M-9 8.500l2 3M-3 10.500l.8 3M3 10.500l-.8 3M9 8.500l-2 3" stroke="#c0392b" stroke-width="2"/>' })}
      ${leader(143, 67, .98, { skin: '#dba67c', skinDark: '#b27a52', robe: '#5b4a8c', robeDark: '#40336a',
        back: '<path d="M-2-58c-14 0-24 10-25 26 6-4 10-5 14-5L15-40c4 0 8 2 12 6C27-50 14-58-2-58z" fill="#d8443a"/>', front: '<path d="M-10-12c2 9 6 12 10 12s8-3 10-12c-3 3-6 3.600-10 3.600S-7-9-10-12z" fill="#5a3826"/><path d="M-14-24c-2-15 4-22 14-22s16 7 14 22l-1 12-5-3-1-10H-7l-1 10-5 3z" fill="#d9a03a"/><path d="M4-45.600C12-43 15.500-36 14-24l-1 12-5-3-1-10H3C5-33 5-40 4-45.600z" fill="#a87420"/><path d="M-1.600-26h3.200v9h-3.200z" fill="#d9a03a"/><path d="M-12-31c8-3 16-3 24 0" fill="none" stroke="#fff0b8" stroke-width="1.300"/>' })}
      ${leader(100, 72, 1.22, { skin: '#eec09a', skinDark: '#c48f68', robe: '#fbf4e4', robeDark: '#d8ccb4',
        back: '', front: '<path d="M-12-24c-1-10 4-15.500 12-15.500S13-34 12-24c-2-5-4-7.500-6-8-4 1.500-9 1.500-13 0-2 1-4 3-5 8z" fill="#6b4630"/>' + laurel + '<path d="M-22 11C-10 3 6 8 16 30v40H4V30C-2 19-11 14-24.500 17z" fill="#c23a34"/><path d="M-22 11c12-8 28-3 38 19v40h-3.500V30C5 13-9 8-23.200 13.500z" fill="#e8b84a"/>' })}`,
  };
  root.SWStartArt = id => root.START.svg((SCENE[id] || SCENE.base)('sw-' + id));
})(window);

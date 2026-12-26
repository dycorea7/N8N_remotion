/** 글자 폭 어림값 (글자 크기를 1로 봤을 때). 한글은 넓고 숫자·영문·부호는 좁다 */
export const emWidth = (s?: string) =>
  [...(s || '')].reduce((w, c) => w + (/[\u1100-\u11ff\u3040-\u30ff\u3130-\u318f\u3400-\u9fff\uac00-\ud7a3㎡㎢㎥]/.test(c) ? 0.96 : /[\s.,:'|]/.test(c) ? 0.3 : 0.62), 0);

/** 숫자 카드: 앞말+숫자+단위가 한 줄에 들어가는 숫자 크기 (이미 들어가면 그대로). pre·suf = 숫자 대비 앞말·단위 글자 크기 */
export const fitStat = (size: number, maxW: number, v: { prefix?: string; suffix?: string }, final: string, pre: number, suf: number) =>
  Math.min(size, Math.floor((maxW - 30) / Math.max(0.1, emWidth(v.prefix) * pre + emWidth(final) + emWidth(v.suffix) * suf)));

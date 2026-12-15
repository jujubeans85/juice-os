// A small original score in F. All voices are synthesised offline on this device.
globalThis.musicDemo = () => {
  const rate = 24000, frames = 34 * rate;
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const pcm = new Float32Array(frames);
  const period = 8192, mask = period - 1;
  const sine = new Float32Array(period), bow = new Float32Array(period);
  for (let i = 0; i < period; i++) {
    const p = i * Math.PI * 2 / period;
    sine[i] = Math.sin(p);
    for (let j = 1; j <= 9; j++) bow[i] += Math.sin(p*j + j*.39) / Math.pow(j, 1.37);
  }
  const pitch = midi => period * 440 * 2 ** ((midi - 69) / 12) / rate;
  const end = (start, seconds) => Math.min(frames - start, Math.round(seconds * rate));
  const ease = t => t >= 1 ? 1 : t*t*(3 - 2*t);

  // Hammer tone, two slightly detuned wires and short, bright overtones.
  function key(time, midi, velocity, pan, bass = false) {
    const start = Math.round(time * rate), n = end(start, bass ? 3.4 : 3.65);
    const dp = pitch(midi), a = velocity * Math.sqrt(.5 - pan), b = velocity * Math.sqrt(.5 + pan);
    const decay = Math.exp(-(bass ? 1.35 : 1.75) / rate);
    const attack = 1 / (rate * (bass ? .022 : .006));
    let env = 1, tip = 1;
    for (let j = 0; j < n; j++) {
      const p = j*dp;
      const body = .61*sine[p & mask] + .39*sine[(p*1.002) & mask]
        + (.20 + .19*env)*sine[(p*2.0008) & mask] + .11*env*sine[(p*3.003) & mask];
      const hit = tip*(.12*sine[(p*4.012) & mask] + .075*sine[(p*5.38) & mask]);
      const v = env * ease(j*attack) * (body + hit);
      L[start+j] += a*v;
      R[start+j] += b*v;
      env *= decay;
      tip *= .99965;
    }
  }
  function strings(time, midi, volume, pan, solo = false) {
    const start = Math.round(time * rate), n = end(start, solo ? 2.48 : 3.6);
    const d = pitch(midi), a = volume * Math.sqrt(.5 - pan), b = volume * Math.sqrt(.5 + pan);
    const attack = 1 / (rate*(solo ? .26 : 1.36)), release = 1 / (rate*(solo ? .62 : 1.92));
    const vibrato = period * (4.7 + midi % 7 * .084) / rate;
    let p = midi * 389, q = midi * 974;
    for (let j = 0; j < n; j++) {
      const env = ease(j*attack) * ease((n-j)*release);
      const mod = sine[(j*vibrato) & mask] * (solo ? .0037 : .00165);
      p += d*(.9984 + mod);
      q += d*(1.0019 - mod*.57);
      const x = bow[p & mask], y = bow[q & mask];
      L[start+j] += a*env*(.79*x + .21*y);
      R[start+j] += b*env*(.24*x + .76*y);
    }
  }

  // Each bar lasts two seconds. The final two seconds leave room for the hall.
  const harmony = [
    [41,53,60,67,69], [40,52,60,64,67], [38,53,57,60,65], [34,53,57,62,65],
    [36,55,60,65,67], [33,53,57,60,67], [34,53,58,62,69], [36,52,55,62,67],
    [38,53,57,60,65], [40,55,60,64,67], [41,53,60,67,69], [34,53,57,62,65],
    [31,53,58,62,69], [36,52,58,62,67], [29,53,57,60,65], [41,53,60,67,69]
  ];
  const melody = [
    [69,72,79], [76,74], [72,69,65], [67,69], [72,77,76], [72,69],
    [74,77,81], [79,76], [77,81,84], [83,79,76], [81,79,72], [77,74],
    [69,70,74], [76,74,70], [69,72], [65]
  ];
  const dynamics = [.24,.29,.35,.5,.62,.55,.72,.43,.91,1,.94,.82,.69,.62,.46,.14];
  for (let i = 0; i < harmony.length; i++) {
    const t = i*2, chord = harmony[i], level = dynamics[i];
    if (i > 0) key(t, chord[0], .16*level, .01, true);
    for (let j = 1; j <= 4; j++) strings(t + j*.016, chord[j], .065*level, (j-2.5)*.19);
    key(t+.32, chord[2], .046*level, -.23);
    if (i > 1 && i < 15) {
      key(t+.96, chord[1], .078*level, -.14);
      key(t+1.29, chord[3], .063*level, .26);
      if (i % 2 === 0) key(t+1.79, chord[2]+12, .052*level, .21);
    }
    if (i >= 4 && i <= 14)
      strings(t+.015, [53,52,50,48,50,52,53,57,55,52,53][i-4], .076*level, -.17, true);
    melody[i].forEach((m, j) => {
      const when = j === 0 ? t+.065 : j === 1 ? t+(i%2 ? 1.13 : .79) : t+1.53;
      key(when, m, (.16+level*.13)*(1-j*.16), (m%5-2)*.075);
    });
  }

  // A damped, orthogonal four-line feedback network gives the keys a stereo tail.
  const a = new Float32Array(1171), b = new Float32Array(1429);
  const c = new Float32Array(1579), d = new Float32Array(1873);
  let A = 0, B = 0, C = 0, D = 0, peak = .001;
  for (let i = 0; i < frames; i++) {
    const x = i%a.length, y = i%b.length, z = i%c.length, w = i%d.length;
    A += .54 * (a[x]-A); B += .56 * (b[y]-B);
    C += .52 * (c[z]-C); D += .53 * (d[w]-D);
    a[x] = L[i]+.423*(A+B+C+D);
    b[y] = R[i]+.423*(A-B+C-D);
    c[z] = -R[i]+.423*(A+B-C-D);
    d[w] = L[i]+.423*(A-B-C+D);
    const taper = ease((frames-i)/(2*rate));
    L[i] = (L[i]+.15*(A-C))*taper;
    R[i] = (R[i]+.15*(B+D))*taper;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const gain = .79/peak;
  const file = new ArrayBuffer(44 + frames*4), data = new DataView(file);
  const tag = (offset,str) => {for (let i=0; i<str.length; i++) data.setUint8(offset+i,str.charCodeAt(i))};
  const u16 = (p,v) => data.setUint16(p,v,true), u32 = (p,v) => data.setUint32(p,v,true);
  tag(0,'RIFF');u32(4,file.byteLength-8);tag(8,'WAVEfmt ');u32(16,16);u16(20,1);
  u16(22,2);u32(24,rate);u32(28,rate*4);u16(32,4);u16(34,16);tag(36,'data');u32(40,frames*4);
  for (let i = 0; i < frames; i++) {
    const u = i%(2*rate) - rate*.5;
    const pulse = u >= 0 && u < .13*rate
      ? .075 * Math.sin(Math.PI*u/(.13*rate))**2 * Math.sin(2*Math.PI*880*u/rate) : 0;
    const l = gain*L[i]+pulse, r = gain*R[i]+pulse;
    pcm[i] = (l+r)*.5;
    data.setInt16(44+i*4,Math.round(32767*l),true);
    data.setInt16(46+i*4,Math.round(32767*r),true);
  }
  return {pcm,rate,blob:new Blob([file],{type:'audio/wav'})};
};

// Real WebRTC: the rendered twins canvas (+ their voices) goes through an in-page RTCPeerConnection pair.
// The "remote" side is what the call view shows. No server, no STUN needed (host candidates only).
export async function startLoopback(stream) {
  const a = new RTCPeerConnection(), b = new RTCPeerConnection();
  a.onicecandidate = (e) => { if (e.candidate) b.addIceCandidate(e.candidate).catch(() => {}); };
  b.onicecandidate = (e) => { if (e.candidate) a.addIceCandidate(e.candidate).catch(() => {}); };
  const remote = new MediaStream();
  const gotVideo = new Promise((res) => { b.ontrack = (e) => { remote.addTrack(e.track); if (e.track.kind === 'video') res(); }; });
  for (const t of stream.getTracks()) a.addTrack(t, stream);
  const offer = await a.createOffer(); await a.setLocalDescription(offer); await b.setRemoteDescription(offer);
  const ans = await b.createAnswer(); await b.setLocalDescription(ans); await a.setRemoteDescription(ans);
  for (const s of a.getSenders()) {
    if (s.track && s.track.kind === 'video') {
      try {
        const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
        p.encodings[0].maxBitrate = 8_000_000; p.encodings[0].maxFramerate = 30; p.degradationPreference = 'maintain-resolution';
        await s.setParameters(p);
      } catch (e) { /* not fatal */ }
    }
  }
  await Promise.race([gotVideo, new Promise((_, rej) => setTimeout(() => rej(new Error('webrtc-timeout')), 8000))]);
  // wait until media really flows (ICE connected); some locked-down browsers gather no candidates at all
  await new Promise((res, rej) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (b.connectionState === 'connected' || b.iceConnectionState === 'connected' || b.iceConnectionState === 'completed') { clearInterval(iv); res(); }
      else if (b.connectionState === 'failed' || Date.now() - t0 > 7000) { clearInterval(iv); a.close(); b.close(); rej(new Error(b.iceGatheringState === 'complete' ? 'webrtc-no-connection (ICE ' + b.iceConnectionState + ')' : 'webrtc-timeout')); }
    }, 150);
  });
  let last = null;
  async function stats() {
    const r = await b.getStats(); const out = { state: b.connectionState, ice: b.iceConnectionState };
    const codecs = {};
    r.forEach((s) => { if (s.type === 'codec') codecs[s.id] = s.mimeType; });
    r.forEach((s) => {
      if (s.type === 'inbound-rtp' && s.kind === 'video') {
        Object.assign(out, { width: s.frameWidth, height: s.frameHeight, fps: s.framesPerSecond, framesDecoded: s.framesDecoded, bytes: s.bytesReceived, codec: codecs[s.codecId] || null });
      }
      if (s.type === 'inbound-rtp' && s.kind === 'audio') out.audioBytes = s.bytesReceived;
      if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') out.pair = 'succeeded';
    });
    if (last && out.bytes != null) out.kbps = Math.round(((out.bytes - last.bytes) * 8) / 1000 / Math.max(0.001, (performance.now() - last.t) / 1000));
    last = { bytes: out.bytes || 0, t: performance.now() };
    return out;
  }
  return { a, b, remote, stats, close() { try { a.close(); } catch (e) {} try { b.close(); } catch (e) {} } };
}

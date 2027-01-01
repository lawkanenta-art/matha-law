// Peer-to-peer media between the people in a meeting.
// Every connection has the same three lanes (microphone, camera, screen), agreed once.
// Turning something on or off swaps the track in its lane, so no renegotiation is needed.

const LANES = ["mic", "cam", "screen"];
const KINDS = ["audio", "video", "video"];
const RETRY_MS = 5000;
const MAX_TRIES = 6;

export class Mesh {
  constructor({ iceServers, signal, onMedia, onStuck }) {
    Object.assign(this, { iceServers, signal, onMedia, onStuck });
    this.peers = new Map();
    this.tracks = { mic: null, cam: null, screen: null };
  }

  setTrack(lane, track) {
    this.tracks[lane] = track;
    for (const peer of this.peers.values()) peer.lanes?.[LANES.indexOf(lane)].sender.replaceTrack(track).catch(() => {});
  }

  call(id) {
    const peer = this.#create(id, true);
    for (const kind of KINDS) peer.pc.addTransceiver(kind, { direction: "sendrecv" });
    this.#attach(peer);
    this.#offer(peer);
  }

  /** Signals for one peer are handled strictly in order. */
  receive(id, data) {
    let peer = this.peers.get(id);
    if (!peer) {
      if (data.sdp?.type !== "offer") return;
      peer = this.#create(id, false);
    }
    peer.chain = peer.chain.then(() => this.#handle(peer, data)).catch((e) => console.warn("signal", e));
  }

  close(id) {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.peers.delete(id);
    clearTimeout(peer.timer);
    peer.pc.close();
  }

  /** After our own connection dropped, messages may have been lost: nudge every call that isn't up. */
  nudge() {
    for (const peer of this.peers.values()) {
      if (peer.pc.connectionState === "connected") continue;
      if (peer.caller) this.#offer(peer, true);
      else this.signal(peer.id, { restart: true });
    }
  }

  closeAll() {
    for (const id of [...this.peers.keys()]) this.close(id);
  }

  audioLevel(id) {
    const source = this.peers.get(id)?.lanes?.[0].receiver.getSynchronizationSources?.()[0];
    return source?.audioLevel ?? 0;
  }

  #create(id, caller) {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const peer = { id, pc, caller, lanes: null, waiting: [], offerNo: 0, tries: 0, timer: 0, chain: Promise.resolve() };
    this.peers.set(id, peer);
    pc.onicecandidate = (e) => e.candidate && this.signal(id, { ice: e.candidate });
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        peer.tries = 0;
        clearTimeout(peer.timer);
      }
      if (pc.connectionState !== "failed") return;
      if (caller) this.#offer(peer, true);
      else this.signal(id, { restart: true });
    };
    return peer;
  }

  #attach(peer) {
    peer.lanes = peer.pc.getTransceivers();
    peer.lanes.forEach((lane, i) => {
      lane.direction = "sendrecv";
      lane.sender.replaceTrack(this.tracks[LANES[i]]).catch(() => {});
    });
    const streams = Object.fromEntries(LANES.map((n, i) => [n, new MediaStream([peer.lanes[i].receiver.track])]));
    this.onMedia(peer.id, streams);
  }

  async #offer(peer, iceRestart = false) {
    clearTimeout(peer.timer);
    if (++peer.tries > MAX_TRIES) return this.onStuck(peer.id);
    const n = ++peer.offerNo;
    // Phones lose messages when an app is in the background, so keep calling until it connects.
    peer.timer = setTimeout(() => peer.pc.connectionState !== "connected" && this.#offer(peer, true), RETRY_MS);
    try {
      await peer.pc.setLocalDescription(await peer.pc.createOffer({ iceRestart }));
      this.signal(peer.id, { sdp: peer.pc.localDescription, n });
    } catch (e) {
      console.warn("offer", e);
    }
  }

  async #handle(peer, { sdp, n, ice, restart }) {
    const { pc } = peer;
    if (sdp) {
      if (sdp.type === "answer" && n !== peer.offerNo) return; // answers an older offer
      await pc.setRemoteDescription(sdp);
      if (sdp.type === "offer") {
        if (!peer.lanes) this.#attach(peer);
        await pc.setLocalDescription(await pc.createAnswer());
        this.signal(peer.id, { sdp: pc.localDescription, n });
      }
      for (const c of peer.waiting.splice(0)) await pc.addIceCandidate(c);
    } else if (ice) {
      if (pc.remoteDescription) await pc.addIceCandidate(ice);
      else peer.waiting.push(ice);
    } else if (restart && peer.caller) {
      await this.#offer(peer, true);
    }
  }
}

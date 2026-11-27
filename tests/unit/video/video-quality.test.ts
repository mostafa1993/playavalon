import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectionState, RoomEvent, Track, VideoQuality, type Room } from 'livekit-client';
import { CAPPED_VIDEO, UNCAP_DELAY_MS, watchVideoQuality } from '@/lib/video/videoQuality';

type FakePub = {
  source: Track.Source;
  track: object | undefined;
  setVideoDimensions: ReturnType<typeof vi.fn>;
  setVideoQuality: ReturnType<typeof vi.fn>;
};
type FakeParticipant = { videoTrackPublications: Map<string, FakePub> };

function pub(source = Track.Source.Camera, subscribed = true): FakePub {
  return { source, track: subscribed ? {} : undefined, setVideoDimensions: vi.fn(), setVideoQuality: vi.fn() };
}

/** A connected room with `players` players (you included), each remote one sending a subscribed camera. */
function fakeRoom(players: number) {
  const emitter = new EventEmitter();
  const remoteParticipants = new Map<string, FakeParticipant>();
  let nextId = 0;
  const add = (camera: FakePub) => {
    const participant = { videoTrackPublications: new Map([['cam', camera]]) };
    remoteParticipants.set(`p${nextId++}`, participant);
    return participant;
  };
  const cameras = Array.from({ length: players - 1 }, () => pub());
  cameras.forEach(add);
  const room = Object.assign(emitter, { remoteParticipants, state: ConnectionState.Connected });

  return {
    room: room as unknown as Room,
    cameras,
    setState: (state: ConnectionState) => {
      room.state = state;
    },
    /** A player joins; their camera is not subscribed yet. */
    join: () => {
      const camera = pub(Track.Source.Camera, false);
      emitter.emit(RoomEvent.ParticipantConnected, add(camera));
      return camera;
    },
    subscribe: (camera: FakePub) => {
      camera.track = {};
      emitter.emit(RoomEvent.TrackSubscribed, camera.track, camera, {});
    },
    leave: () => {
      const id = [...remoteParticipants.keys()].pop()!;
      const participant = remoteParticipants.get(id)!;
      remoteParticipants.delete(id);
      emitter.emit(RoomEvent.ParticipantDisconnected, participant);
    },
    reconnected: () => emitter.emit(RoomEvent.Reconnected),
    addScreenShare: () => {
      const share = pub(Track.Source.ScreenShare);
      remoteParticipants.values().next().value!.videoTrackPublications.set('share', share);
      return share;
    },
  };
}

const lifted = (c: FakePub) => c.setVideoQuality.mock.calls.some(([q]) => q === VideoQuality.HIGH);

describe('watchVideoQuality', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('leaves video alone with up to 6 players', () => {
    const r = fakeRoom(5);
    watchVideoQuality(r.room);
    r.subscribe(r.join());
    r.leave();
    vi.advanceTimersByTime(UNCAP_DELAY_MS);
    for (const c of r.cameras) {
      expect(c.setVideoDimensions).not.toHaveBeenCalled();
      expect(c.setVideoQuality).not.toHaveBeenCalled();
    }
  });

  it('caps every received camera at 360p above 6 players', () => {
    const r = fakeRoom(7);
    watchVideoQuality(r.room);
    for (const c of r.cameras) expect(c.setVideoDimensions).toHaveBeenCalledWith(CAPPED_VIDEO);
  });

  it('caps everyone as soon as the 7th player joins, and their camera once it is subscribed', () => {
    const r = fakeRoom(6);
    watchVideoQuality(r.room);
    const newcomer = r.join();
    for (const c of r.cameras) expect(c.setVideoDimensions).toHaveBeenCalledWith(CAPPED_VIDEO);
    expect(newcomer.setVideoDimensions).not.toHaveBeenCalled();

    r.subscribe(newcomer);
    expect(newcomer.setVideoDimensions).toHaveBeenCalledWith(CAPPED_VIDEO);
  });

  it('lifts the cap only after the call has stayed at 6 players for the delay', () => {
    const r = fakeRoom(7);
    watchVideoQuality(r.room);
    r.leave();
    const remaining = r.cameras.slice(0, 5);

    vi.advanceTimersByTime(UNCAP_DELAY_MS - 1);
    for (const c of remaining) expect(lifted(c)).toBe(false);
    vi.advanceTimersByTime(1);
    for (const c of remaining) expect(lifted(c)).toBe(true);
  });

  it('keeps the cap when a player leaves and rejoins within the delay', () => {
    const r = fakeRoom(7);
    watchVideoQuality(r.room);
    r.leave();
    vi.advanceTimersByTime(2000);
    r.subscribe(r.join());
    vi.advanceTimersByTime(UNCAP_DELAY_MS);
    for (const c of r.cameras.slice(0, 5)) expect(lifted(c)).toBe(false);
  });

  it('does not lift the cap mid-reconnect, and lifts it after reconnecting at 6 players', () => {
    const r = fakeRoom(7);
    watchVideoQuality(r.room);
    r.setState(ConnectionState.Reconnecting);
    r.leave();
    vi.advanceTimersByTime(UNCAP_DELAY_MS);
    for (const c of r.cameras.slice(0, 5)) expect(lifted(c)).toBe(false);

    r.setState(ConnectionState.Connected);
    r.reconnected();
    vi.advanceTimersByTime(UNCAP_DELAY_MS);
    for (const c of r.cameras.slice(0, 5)) expect(lifted(c)).toBe(true);
  });

  it('lifts the cap on a camera that was unsubscribed when the cap was lifted, once it is back', () => {
    const r = fakeRoom(7);
    watchVideoQuality(r.room);
    const away = r.cameras[0];
    away.track = undefined;
    r.leave();
    vi.advanceTimersByTime(UNCAP_DELAY_MS);
    expect(lifted(away)).toBe(false);

    r.subscribe(away);
    expect(lifted(away)).toBe(true);
  });

  it('does not cap screen shares', () => {
    const r = fakeRoom(7);
    const share = r.addScreenShare();
    watchVideoQuality(r.room);
    expect(share.setVideoDimensions).not.toHaveBeenCalled();
  });

  it('cleanup lifts the caps it set and stops listening', () => {
    const r = fakeRoom(7);
    const stop = watchVideoQuality(r.room);
    stop();
    for (const c of r.cameras) expect(lifted(c)).toBe(true);

    const newcomer = r.join();
    r.subscribe(newcomer);
    r.leave();
    r.reconnected();
    vi.advanceTimersByTime(UNCAP_DELAY_MS);
    expect(newcomer.setVideoDimensions).not.toHaveBeenCalled();
    for (const c of r.cameras) expect(c.setVideoDimensions).toHaveBeenCalledTimes(1);
  });
});

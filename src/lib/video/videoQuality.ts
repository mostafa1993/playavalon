/**
 * Video quality by call size. With up to HD_VIDEO_MAX_PLAYERS players everyone
 * receives video at up to 720p; above that, each player receives the others'
 * cameras at up to 360p. Cameras keep capturing 720p, but with dynacast a camera
 * stops encoding its 720p copy once nobody receives it, so the cap cuts every
 * player's download, upload and encoding work. Switching only changes what is
 * received: no camera restarts, so nothing blinks.
 */

import {
  ConnectionState,
  RoomEvent,
  Track,
  VideoQuality,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type Room,
} from 'livekit-client';

export const HD_VIDEO_MAX_PLAYERS = 6;
/** How long the call must stay at HD_VIDEO_MAX_PLAYERS or fewer before the cap is lifted. */
export const UNCAP_DELAY_MS = 5000;

// LiveKit asks the server for the smaller (by area) of a tile's size and the
// requested size, and the server sends the smallest layer at least that tall.
// A square 360 cap is smaller than any square tile taller than 360px, so those
// get the 360p layer; smaller tiles still get the small layers adaptive
// streaming picks for them.
export const CAPPED_VIDEO: Track.Dimensions = { width: 360, height: 360 };

/**
 * Players are counted the way the video grid shows them: you plus everyone
 * visible in the room, so voice bots and players with their camera off count.
 */
export function capsVideo(room: Room): boolean {
  return room.remoteParticipants.size + 1 > HD_VIDEO_MAX_PLAYERS;
}

/**
 * Caps every received camera at 360p as soon as the call has more than
 * HD_VIDEO_MAX_PLAYERS players, and lifts the cap once it has stayed at or
 * under that for UNCAP_DELAY_MS. Returns the cleanup, which lifts any cap it set.
 */
export function watchVideoQuality(room: Room): () => void {
  const capped = new Set<RemoteTrackPublication>();
  let liftTimer: ReturnType<typeof setTimeout> | undefined;

  const cap = (pub: RemoteTrackPublication) => {
    if (pub.source !== Track.Source.Camera || !pub.track) return;
    pub.setVideoDimensions(CAPPED_VIDEO);
    capped.add(pub);
  };
  // Hands the camera back to adaptive streaming. A camera without a track
  // stays capped here and is lifted when it is subscribed again.
  const lift = (pub: RemoteTrackPublication) => {
    if (!pub.track || !capped.delete(pub)) return;
    pub.setVideoQuality(VideoQuality.HIGH);
  };
  const liftAll = () => capped.forEach(lift);

  const update = () => {
    if (capsVideo(room)) {
      clearTimeout(liftTimer);
      liftTimer = undefined;
      for (const participant of room.remoteParticipants.values()) {
        for (const pub of participant.videoTrackPublications.values()) cap(pub);
      }
    } else if (capped.size > 0 && liftTimer === undefined) {
      liftTimer = setTimeout(() => {
        liftTimer = undefined;
        // Counts are partial mid-reconnect; Reconnected runs update() again.
        if (room.state === ConnectionState.Connected && !capsVideo(room)) liftAll();
      }, UNCAP_DELAY_MS);
    }
  };
  const onSubscribed = (_track: RemoteTrack, pub: RemoteTrackPublication) => {
    if (capsVideo(room)) cap(pub);
    else lift(pub);
  };
  const onDisconnected = (participant: RemoteParticipant) => {
    for (const pub of participant.videoTrackPublications.values()) capped.delete(pub);
    update();
  };

  room.on(RoomEvent.ParticipantConnected, update);
  room.on(RoomEvent.ParticipantDisconnected, onDisconnected);
  room.on(RoomEvent.TrackSubscribed, onSubscribed);
  room.on(RoomEvent.Reconnected, update);
  update();
  return () => {
    room.off(RoomEvent.ParticipantConnected, update);
    room.off(RoomEvent.ParticipantDisconnected, onDisconnected);
    room.off(RoomEvent.TrackSubscribed, onSubscribed);
    room.off(RoomEvent.Reconnected, update);
    clearTimeout(liftTimer);
    if (room.state === ConnectionState.Connected) liftAll();
  };
}

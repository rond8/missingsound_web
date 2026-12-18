import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

// Every signed-in musician on the JamMeet page announces which room they
// are in on one shared Realtime Presence channel. That is enough to build
// the room directory and to auto-match people without a database table.
const LOBBY_CHANNEL = 'jammeet-lobby'

/**
 * Turn the lobby presence state into a list of active rooms.
 *
 * - a room's `count` excludes the current user, so it is the number of
 *   other musicians already inside;
 * - `oldestJoinedAt` is the earliest join time in the room. It is used to
 *   merge two lonely rooms deterministically: the newer room moves into
 *   the older one;
 * - `isPrivate` marks invite-only rooms so random matching skips them.
 */
function readRooms(channel, selfId) {
  const state = channel?.presenceState?.() || {}
  const rooms = new Map()
  const seen = new Set()

  for (const [presenceKey, metas] of Object.entries(state)) {
    for (const meta of metas || []) {
      const roomId = String(meta?.roomId || '')
      if (!roomId) continue

      // A person with two tabs is still one musician.
      const dedupeKey = `${roomId}:${presenceKey}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)

      let room = rooms.get(roomId)
      if (!room) {
        room = {
          roomId,
          count: 0,
          oldestJoinedAt: Number.POSITIVE_INFINITY,
          isPrivate: false
        }
        rooms.set(roomId, room)
      }

      if (presenceKey !== selfId) room.count += 1
      if (meta?.private) room.isPrivate = true

      const joined = Number(meta?.joinedAt) || 0
      if (joined && joined < room.oldestJoinedAt) room.oldestJoinedAt = joined
    }
  }

  return Array.from(rooms.values()).map((room) => ({
    ...room,
    oldestJoinedAt: Number.isFinite(room.oldestJoinedAt)
      ? room.oldestJoinedAt
      : Date.now()
  }))
}

/**
 * Keeps this client visible in the JamMeet lobby.
 *
 * While searching, `roomId` is empty. Once inside a room it holds the room
 * UUID together with the time this client joined, which lets other
 * clients count the room and decide whether it still has seats.
 */
export function useJamLobby({ userId, active, roomId, joinedAt, isPrivate }) {
  const [rooms, setRooms] = useState([])
  const [ready, setReady] = useState(false)
  const channelRef = useRef(null)
  const infoRef = useRef({ roomId, joinedAt, isPrivate })

  infoRef.current = { roomId, joinedAt, isPrivate }

  useEffect(() => {
    if (!active || !userId) return undefined

    const selfId = String(userId)
    let cancelled = false

    const channel = supabase.channel(LOBBY_CHANNEL, {
      config: {
        presence: { key: selfId },
        broadcast: { self: false }
      }
    })
    channelRef.current = channel

    const refresh = () => {
      if (cancelled) return
      setRooms(readRooms(channel, selfId))
    }

    channel
      .on('presence', { event: 'sync' }, refresh)
      .on('presence', { event: 'join' }, refresh)
      .on('presence', { event: 'leave' }, refresh)
      .subscribe((status) => {
        if (cancelled) return
        if (status === 'SUBSCRIBED') {
          setReady(true)
          const info = infoRef.current
          Promise.resolve(
            channel.track({
              roomId: info.roomId || '',
              joinedAt: info.joinedAt || Date.now(),
              private: !!info.isPrivate
            })
          ).catch(() => {})
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setReady(false)
        }
      })

    return () => {
      cancelled = true
      setReady(false)
      setRooms([])
      channelRef.current = null
      supabase.removeChannel(channel)
    }
  }, [active, userId])

  // Re-announce whenever this client moves between the lobby and a room.
  useEffect(() => {
    if (!ready) return
    const channel = channelRef.current
    if (!channel) return
    Promise.resolve(
      channel.track({
        roomId: roomId || '',
        joinedAt: joinedAt || Date.now(),
        private: !!isPrivate
      })
    ).catch(() => {})
  }, [ready, roomId, joinedAt, isPrivate])

  return { rooms, ready }
}

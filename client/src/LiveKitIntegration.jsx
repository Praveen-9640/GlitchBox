import { useState, useRef, useEffect, useCallback } from 'react'
import { getTokenEndpoint, getLiveKitUrl } from './config'

let livekitClientPromise = null
let livekitClientImported = false

async function getLiveKitClient() {
  if (livekitClientImported) {
    return livekitClientPromise
  }
  livekitClientImported = true
  try {
    livekitClientPromise = import('livekit-client')
    return await livekitClientPromise
  } catch (error) {
    console.error('Failed to import livekit-client:', error)
    livekitClientPromise = null
    return null
  }
}

function isScreenPublication(publication, LiveKit) {
  const src = publication?.source
  const name = String(publication?.trackName || '')
  return (
    src === LiveKit?.Track?.Source?.ScreenShare ||
    src === LiveKit?.Track?.Source?.ScreenShareAudio ||
    src === 'screen_share' ||
    src === 'screen_share_audio' ||
    name.startsWith('screen')
  )
}

export function useLiveKit(roomCode, name, socketRef) {
  const [localStream, setLocalStream] = useState(null)
  const [localScreenStream, setLocalScreenStream] = useState(null)
  const [remoteStreams, setRemoteStreams] = useState([])
  const [remoteCameraStates, setRemoteCameraStates] = useState({})
  const [activeSpeakerIds, setActiveSpeakerIds] = useState([])
  const speakerHoldTimerRef = useRef(null)
  const screenShareTracksRef = useRef([])
  const [liveKitError, setLiveKitError] = useState(null)
  const [isConnected, setIsConnected] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState('disconnected') // disconnected | connecting | connected | reconnecting | auth_failed
  const [tokenLoading, setTokenLoading] = useState(false)
  const [demoMode, setDemoMode] = useState(false)

  const roomRef = useRef(null)
  const localVideoRef = useRef(null)
  const remoteTracksRef = useRef(new Map()) // trackSid -> { track, participantIdentity, kind }
  const localTracksRef = useRef(new Map()) // trackKind -> { track, publication }
  const isMountedRef = useRef(true)
  const isConnectingRef = useRef(false)
  const sessionRef = useRef(0)
  const cameraSyncSeqRef = useRef(0)
  const cameraSyncQueueRef = useRef(Promise.resolve())

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const roomCodeRef = useRef(roomCode)
  const nameRef = useRef(name)
  roomCodeRef.current = roomCode
  nameRef.current = name

  async function generateToken(overrideRoomCode, overrideIdentity) {
    const targetRoom = overrideRoomCode ?? roomCodeRef.current
    const targetName = nameRef.current || 'Guest'
    const targetIdentity = overrideIdentity || targetName
    const endpoint = getTokenEndpoint(new URLSearchParams({
      room: targetRoom,
      participantIdentity: targetIdentity,
      participantName: targetName
    }))
    try {
      setTokenLoading(true)
      const response = await fetch(endpoint)
      const contentType = response.headers.get('content-type') || ''
      const rawBody = await response.text()

      let data = null
      if (contentType.toLowerCase().includes('application/json')) {
        try {
          data = JSON.parse(rawBody)
        } catch (parseErr) {
          throw new Error(`Invalid JSON from ${endpoint} (HTTP ${response.status}): ${parseErr.message}`)
        }
      }

      if (!response.ok) {
        const serverMsg = data?.error || data?.message
        throw new Error(serverMsg || `LiveKit token request failed with HTTP ${response.status}`)
      }

      if (!data) {
        throw new Error(`Expected JSON from ${endpoint} (HTTP ${response.status}), received ${contentType || 'unknown'}`)
      }

      if (!data.success || !data.token) {
        throw new Error(data.error || data.message || 'LiveKit token unavailable from backend')
      }

      const resolvedUrl = (typeof data.url === 'string' && data.url.trim()) ? data.url.trim() : getLiveKitUrl()
      if (!resolvedUrl) {
        throw new Error('LiveKit server URL missing from backend token response')
      }

      return {
        token: data.token,
        url: resolvedUrl
      }
    } catch (error) {
      console.error('LiveKit token error:', error?.message || error)
      if (isMountedRef.current) {
        setLiveKitError(error?.message || `LiveKit token request failed`)
      }
      return null
    } finally {
      if (isMountedRef.current) {
        setTokenLoading(false)
      }
    }
  }

  function cleanupRoom() {
    sessionRef.current++
    cameraSyncSeqRef.current++
    isConnectingRef.current = false
    // Stop all local tracks first
    localTracksRef.current.forEach((entry) => {
      entry.track?.stop()
    })
    localTracksRef.current.clear()
    screenShareTracksRef.current.forEach((t) => t?.stop())
    screenShareTracksRef.current = []
    if (isMountedRef.current) setLocalScreenStream(null)

    if (roomRef.current) {
      // Remove event listeners
      roomRef.current.off('trackSubscribed')
      roomRef.current.off('trackUnsubscribed')
      roomRef.current.off('trackPublished')
      roomRef.current.off('trackUnpublished')
      roomRef.current.off('trackMuted')
      roomRef.current.off('trackUnmuted')
      roomRef.current.off('participantConnected')
      roomRef.current.off('participantDisconnected')
      roomRef.current.off('disconnected')
      roomRef.current.off('connectionStateChanged')
      roomRef.current.off('localTrackPublished')
      roomRef.current.off('localTrackUnpublished')

      // Disconnect and cleanup
      roomRef.current.disconnect().catch(console.warn)
      roomRef.current = null
    }
    remoteTracksRef.current.clear()
    if (isMountedRef.current) {
      setRemoteStreams([])
      setRemoteCameraStates({})
      setIsConnected(false)
    }
  }

  function stopLocalStream() {
    localStream?.getTracks().forEach(track => track.stop())
    if (isMountedRef.current) {
      setLocalStream(null)
    }
  }

  async function startLiveKit(options = {}) {
    if (isConnectingRef.current) {
      return
    }
    isConnectingRef.current = true

    const overrideRoomCode = typeof options === 'string' ? options : options?.roomCode
    const overrideIdentity = typeof options === 'object' ? options?.participantIdentity : undefined
    const existingStream = typeof options === 'object' ? options?.stream : undefined
    const publishRawVideo = typeof options === 'object' && options?.publishRawVideo !== undefined
      ? Boolean(options.publishRawVideo)
      : true

    try {
      // Properly disconnect any previous LiveKit room instance before reconnecting
      cleanupRoom()
      const sessionId = ++sessionRef.current
      if (isMountedRef.current) {
        setLiveKitError(null)
        setIsConnected(false)
        setConnectionStatus('connecting')
        setDemoMode(false)
      }

      // Reuse existing stream if provided; otherwise request audio-only so camera starts OFF by default
      let stream = existingStream || null
      if (!stream) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
          })
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true })
          } catch {
            stream = null
          }
        }
      }

      if (!isMountedRef.current || sessionId !== sessionRef.current) {
        if (!existingStream && stream) {
          stream.getTracks().forEach(track => track.stop())
        }
        return
      }

      if (stream) {
        setLocalStream(stream)
      }

      // Generate token & trusted LiveKit URL from backend
      const tokenResult = await generateToken(overrideRoomCode, overrideIdentity)
      if (!isMountedRef.current || sessionId !== sessionRef.current) return

      if (!tokenResult?.token) {
        if (isMountedRef.current) {
          setDemoMode(false)
          setIsConnected(false)
          setConnectionStatus('auth_failed')
          setLiveKitError(prev => prev || 'LiveKit authentication unavailable from backend')
        }
        return
      }

      const { token, url: livekitUrl } = tokenResult

      // Import LiveKit client
      const LiveKit = await getLiveKitClient()
      if (!isMountedRef.current || sessionId !== sessionRef.current) return
      if (!LiveKit) {
        if (isMountedRef.current) {
          setDemoMode(true)
          setLiveKitError('LiveKit client not available - running in demo mode')
        }
        return
      }

      const { Room, RoomEvent, Track, TrackPublication } = LiveKit

      // Create room instance (never stop caller-owned camera tracks on unpublish)
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        stopLocalTrackOnUnpublish: false,
      })
      roomRef.current = room

      // Set up event handlers BEFORE connecting
      room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        console.log('Track subscribed:', track.kind, 'from', participant.identity)
        if (track.kind === 'video' && typeof publication?.setVideoQuality === 'function' && LiveKit.VideoQuality) {
          try {
            publication.setVideoQuality(LiveKit.VideoQuality.HIGH)
          } catch {}
        }
        const isScreen = isScreenPublication(publication, LiveKit)
        const trackSid = publication.trackSid
        remoteTracksRef.current.forEach((value, key) => {
          if (
            value.participantIdentity === participant.identity &&
            value.kind === track.kind &&
            Boolean(value.isScreenShare) === Boolean(isScreen) &&
            key !== trackSid
          ) {
            remoteTracksRef.current.delete(key)
          }
        })
        remoteTracksRef.current.set(trackSid, {
          track,
          participantIdentity: participant.identity,
          kind: track.kind,
          isScreenShare: Boolean(isScreen),
          muted: Boolean(publication?.isMuted)
        })
        updateRemoteStreams()
        syncRemoteCameraStates(room)
      })

      room.on(RoomEvent.TrackPublished, (publication, participant) => {
        if (publication.track && participant) {
          remoteTracksRef.current.set(publication.trackSid, {
            track: publication.track,
            participantIdentity: participant.identity,
            kind: publication.track.kind,
            isScreenShare: isScreenPublication(publication, LiveKit),
            muted: Boolean(publication.isMuted)
          })
          updateRemoteStreams()
        } else if (!publication.isSubscribed && typeof publication.setSubscribed === 'function') {
          try {
            publication.setSubscribed(true)
          } catch {}
        }
        syncRemoteCameraStates(room)
      })

      room.on(RoomEvent.TrackUnpublished, (publication) => {
        if (publication?.trackSid) {
          remoteTracksRef.current.delete(publication.trackSid)
          updateRemoteStreams()
        }
        syncRemoteCameraStates(room)
      })

      room.on(RoomEvent.TrackMuted, (publication) => {
        if (publication?.trackSid && remoteTracksRef.current.has(publication.trackSid)) {
          const entry = remoteTracksRef.current.get(publication.trackSid)
          remoteTracksRef.current.set(publication.trackSid, { ...entry, muted: true })
          updateRemoteStreams()
        }
        syncRemoteCameraStates(room)
      })

      room.on(RoomEvent.TrackUnmuted, (publication) => {
        if (publication?.trackSid && remoteTracksRef.current.has(publication.trackSid)) {
          const entry = remoteTracksRef.current.get(publication.trackSid)
          remoteTracksRef.current.set(publication.trackSid, { ...entry, muted: false })
          updateRemoteStreams()
        }
        syncRemoteCameraStates(room)
      })

      room.on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
        console.log('Track unsubscribed:', track.kind, 'from', participant.identity)
        const trackSid = publication.trackSid
        remoteTracksRef.current.delete(trackSid)
        updateRemoteStreams()
        syncRemoteCameraStates(room)
      })

      room.on(RoomEvent.ParticipantConnected, (participant) => {
        console.log('Participant connected:', participant.identity)
        participant.trackPublications.forEach((publication) => {
          if (publication.track) {
            remoteTracksRef.current.set(publication.trackSid, {
              track: publication.track,
              participantIdentity: participant.identity,
              kind: publication.track.kind,
              isScreenShare: isScreenPublication(publication, LiveKit),
              muted: Boolean(publication.isMuted)
            })
          } else if (typeof publication.setSubscribed === 'function' && !publication.isSubscribed) {
            publication.setSubscribed(true)
          }
        })
        updateRemoteStreams()
        syncRemoteCameraStates(room)
      })

      room.on(RoomEvent.ParticipantDisconnected, (participant) => {
        console.log('Participant disconnected:', participant.identity)
        // Clean up tracks from this participant
        remoteTracksRef.current.forEach((value, key) => {
          if (value.participantIdentity === participant.identity) {
            remoteTracksRef.current.delete(key)
          }
        })
        updateRemoteStreams()
        syncRemoteCameraStates(room)
      })

      room.on(RoomEvent.Disconnected, (reason) => {
        console.log('Room disconnected:', reason)
        if (isMountedRef.current) {
          setIsConnected(false)
          setRemoteStreams([])
          if (reason) {
            setLiveKitError(`Disconnected: ${reason}`)
          }
        }
        roomRef.current = null
        remoteTracksRef.current.clear()
      })

      room.on(RoomEvent.ConnectionStateChanged, (state) => {
        console.log('Connection state changed:', state)
        if (!isMountedRef.current) return
        if (state === LiveKit.ConnectionState.Connected) {
          setIsConnected(true)
          setConnectionStatus('connected')
          setLiveKitError(null)
          setDemoMode(false)
        } else if (state === LiveKit.ConnectionState.Reconnecting) {
          setConnectionStatus('reconnecting')
        } else if (state === LiveKit.ConnectionState.Connecting) {
          setConnectionStatus('connecting')
        } else if (state === LiveKit.ConnectionState.Disconnected) {
          setIsConnected(false)
          setConnectionStatus(prev => (prev === 'auth_failed' ? 'auth_failed' : 'disconnected'))
        }
      })

      room.on(RoomEvent.LocalTrackPublished, (publication, participant) => {
        console.log('Local track published:', publication.trackSid, publication.kind)
      })

      room.on(RoomEvent.LocalTrackUnpublished, (publication, participant) => {
        console.log('Local track unpublished:', publication.trackSid)
      })

      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (!isMountedRef.current) return
        const ids = (speakers || []).map((s) => s.identity).filter(Boolean)
        if (speakerHoldTimerRef.current) {
          clearTimeout(speakerHoldTimerRef.current)
          speakerHoldTimerRef.current = null
        }
        if (ids.length > 0) {
          setActiveSpeakerIds(ids)
        } else {
          speakerHoldTimerRef.current = setTimeout(() => {
            if (isMountedRef.current) setActiveSpeakerIds([])
          }, 450)
        }
      })

      // Connect to the LiveKit server URL returned by the trusted backend
      try {
        await room.connect(livekitUrl, token, {
          autoSubscribe: true,
        })
      } catch (connectError) {
        console.error('Room connect failed:', connectError?.message || connectError)
        if (isMountedRef.current) {
          setDemoMode(false)
          setConnectionStatus('auth_failed')
          setLiveKitError(`LiveKit authentication/connection failed: ${connectError?.message || 'unable to connect'}`)
          setIsConnected(false)
        }
        cleanupRoom()
        return
      }
      if (!isMountedRef.current || sessionId !== sessionRef.current || roomRef.current !== room) {
        room.disconnect().catch(() => {})
        return
      }

      // Publish local tracks if stream is available
      try {
        if (stream) {
          const videoTrack = publishRawVideo ? stream.getVideoTracks()[0] : null
          if (videoTrack) {
            const videoPublication = await room.localParticipant.publishTrack(videoTrack, {
              name: 'camera',
              source: Track.Source.Camera,
              simulcast: true,
              degradationPreference: 'maintain-resolution',
              videoEncoding: {
                maxBitrate: 1_500_000,
                maxFramerate: 30
              }
            })
            localTracksRef.current.set('camera', { track: videoTrack, publication: videoPublication })
          }

          const audioTrack = stream.getAudioTracks()[0]
          if (audioTrack) {
            const audioPublication = await room.localParticipant.publishTrack(audioTrack, {
              name: 'microphone',
              source: Track.Source.Microphone,
            })
            localTracksRef.current.set('microphone', { track: audioTrack, publication: audioPublication })
          }
        }

        // Collect any already-subscribed tracks and ensure subscription on existing remote participants
        room.remoteParticipants.forEach((participant) => {
          participant.trackPublications.forEach((publication) => {
            if (publication.track) {
              remoteTracksRef.current.set(publication.trackSid, {
                track: publication.track,
                participantIdentity: participant.identity,
                kind: publication.track.kind,
                isScreenShare: isScreenPublication(publication, LiveKit),
                muted: Boolean(publication.isMuted)
              })
            } else if (typeof publication.setSubscribed === 'function' && !publication.isSubscribed) {
              publication.setSubscribed(true)
            }
          })
        })
        updateRemoteStreams()
        syncRemoteCameraStates(room)

      } catch (publishError) {
        console.error('Failed to publish local tracks:', publishError)
        if (isMountedRef.current) {
          setLiveKitError(`Failed to publish tracks: ${publishError.message}`)
        }
        // Don't disconnect - we're still connected to the room
      }

    } catch (error) {
      console.error('LiveKit error:', error?.message || error)
      if (isMountedRef.current) {
        setDemoMode(false)
        setConnectionStatus('auth_failed')
        setLiveKitError(`Unable to start LiveKit: ${error?.message || 'unknown error'}`)
        setIsConnected(false)
      }
      cleanupRoom()
    } finally {
      isConnectingRef.current = false
    }
  }

  function syncRemoteCameraStates(room) {
    if (!isMountedRef.current) return
    if (!room) {
      setRemoteCameraStates({})
      return
    }
    const next = {}
    room.remoteParticipants.forEach((participant) => {
      const videoPubs = Array.from(participant.trackPublications.values()).filter(
        (pub) => (pub.kind === 'video' || pub.source === 'camera') && pub.source !== 'screen_share' && !String(pub.trackName || '').startsWith('screen')
      )
      next[participant.identity] = videoPubs.some((pub) => !pub.isMuted)
    })
    setRemoteCameraStates(next)
  }

  function updateRemoteStreams() {
    if (!isMountedRef.current) return
    const streams = []
    remoteTracksRef.current.forEach((value) => {
      if (value.kind === 'video' && value.muted) return
      // Create a MediaStream from the track
      const mediaStream = new MediaStream()
      mediaStream.addTrack(value.track.mediaStreamTrack)
      streams.push({
        id: value.track.sid,
        stream: mediaStream,
        participantIdentity: value.participantIdentity,
        kind: value.kind,
        isScreenShare: Boolean(value.isScreenShare)
      })
    })
    setRemoteStreams(streams)
  }

  function stopLiveKit() {
    cleanupRoom()
    stopLocalStream()
    if (isMountedRef.current) {
      setDemoMode(false)
    }
  }

  // Toggle microphone
  const toggleMicrophone = useCallback(async () => {
    if (!roomRef.current || !isConnected) return

    try {
      const entry = localTracksRef.current.get('microphone')
      if (entry && entry.track) {
        await entry.track.setEnabled(!entry.track.enabled)
      } else {
        // No microphone track published yet - create and publish one
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        const audioTrack = stream.getAudioTracks()[0]
        if (audioTrack) {
          const audioPublication = await roomRef.current.localParticipant.publishTrack(audioTrack, {
            name: 'microphone',
            source: Track.Source.Microphone,
          })
          localTracksRef.current.set('microphone', { track: audioTrack, publication: audioPublication })
        } else {
          stream.getTracks().forEach(t => t.stop())
        }
      }
    } catch (error) {
      console.error('Failed to toggle microphone:', error)
    }
  }, [isConnected])

  // Toggle camera
  const toggleCamera = useCallback(async () => {
    if (!roomRef.current || !isConnected) return

    try {
      const entry = localTracksRef.current.get('camera')
      if (entry && entry.track) {
        await entry.track.setEnabled(!entry.track.enabled)
      } else {
        // No camera track published yet - create and publish one
        const stream = await navigator.mediaDevices.getUserMedia({ video: true })
        const videoTrack = stream.getVideoTracks()[0]
        if (videoTrack) {
          const videoPublication = await roomRef.current.localParticipant.publishTrack(videoTrack, {
            name: 'camera',
            source: Track.Source.Camera,
          })
          localTracksRef.current.set('camera', { track: videoTrack, publication: videoPublication })
        } else {
          stream.getTracks().forEach(t => t.stop())
        }
      }
    } catch (error) {
      console.error('Failed to toggle camera:', error)
    }
  }, [isConnected])

  const syncCameraStream = useCallback((mediaStream, enabled) => {
    const seq = ++cameraSyncSeqRef.current
    const run = async () => {
      if (seq !== cameraSyncSeqRef.current) return
      const room = roomRef.current
      if (!room) return
      try {
        const LiveKit = await getLiveKitClient()
        if (seq !== cameraSyncSeqRef.current || roomRef.current !== room) return
        const existing = localTracksRef.current.get('camera')
        if (enabled && mediaStream) {
          const videoTrack = mediaStream.getVideoTracks()[0]
          if (!videoTrack || videoTrack.readyState === 'ended') return
          if (existing?.track === videoTrack) {
            videoTrack.enabled = true
            if (existing.publication?.isMuted && typeof existing.publication.unmute === 'function') {
              await existing.publication.unmute().catch(() => {})
            }
            return
          }
          if (existing?.track) {
            // Pass stopOnUnpublish=false so switching modes never stops the real camera track
            await room.localParticipant.unpublishTrack(existing.track, false).catch(() => {})
            localTracksRef.current.delete('camera')
          }
          if (seq !== cameraSyncSeqRef.current || roomRef.current !== room || videoTrack.readyState === 'ended') return
          const isCanvasTrack = typeof videoTrack.label === 'string' && videoTrack.label.toLowerCase().includes('canvas')
          const videoPublication = await room.localParticipant.publishTrack(videoTrack, {
            name: 'camera',
            source: LiveKit?.Track?.Source?.Camera,
            simulcast: !isCanvasTrack,
            degradationPreference: 'maintain-resolution',
            videoEncoding: isCanvasTrack
              ? { maxBitrate: 800_000, maxFramerate: 15 }
              : { maxBitrate: 1_500_000, maxFramerate: 30 }
          })
          if (seq !== cameraSyncSeqRef.current || roomRef.current !== room) {
            await room.localParticipant.unpublishTrack(videoTrack, false).catch(() => {})
            return
          }
          localTracksRef.current.set('camera', { track: videoTrack, publication: videoPublication })
        } else if (!enabled && existing?.track) {
          await room.localParticipant.unpublishTrack(existing.track, false).catch(() => {})
          localTracksRef.current.delete('camera')
        }
      } catch (error) {
        console.error('Failed to sync camera track with LiveKit:', error)
      }
    }
    cameraSyncQueueRef.current = cameraSyncQueueRef.current.then(run, run)
    return cameraSyncQueueRef.current
  }, [])

  const stopScreenShare = useCallback(async () => {
    const room = roomRef.current
    const tracks = screenShareTracksRef.current
    screenShareTracksRef.current = []
    for (const track of tracks) {
      try {
        if (room) await room.localParticipant.unpublishTrack(track, false).catch(() => {})
      } catch {}
      try { track.stop() } catch {}
    }
    if (isMountedRef.current) setLocalScreenStream(null)
  }, [])

  const startScreenShare = useCallback(async (onEnded) => {
    const room = roomRef.current
    if (!room || !navigator.mediaDevices?.getDisplayMedia) {
      return { ok: false, error: 'Screen sharing is not supported in this browser or room is not connected.' }
    }
    try {
      await stopScreenShare()
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 } },
        audio: true,
      })
      const LiveKit = await getLiveKitClient()
      const videoTrack = displayStream.getVideoTracks()[0]
      const audioTrack = displayStream.getAudioTracks()[0]
      const tracks = []
      if (videoTrack) {
        tracks.push(videoTrack)
        await room.localParticipant.publishTrack(videoTrack, {
          name: 'screen-share',
          source: LiveKit?.Track?.Source?.ScreenShare,
        })
        videoTrack.onended = () => {
          stopScreenShare()
          if (typeof onEnded === 'function') onEnded()
        }
      }
      if (audioTrack) {
        tracks.push(audioTrack)
        await room.localParticipant.publishTrack(audioTrack, {
          name: 'screen-audio',
          source: LiveKit?.Track?.Source?.ScreenShareAudio,
        })
      }
      screenShareTracksRef.current = tracks
      if (isMountedRef.current) setLocalScreenStream(displayStream)
      return { ok: true, hasAudio: Boolean(audioTrack) }
    } catch (err) {
      return { ok: false, error: err?.message || 'Screen share permission denied' }
    }
  }, [stopScreenShare])

  const syncMicEnabled = useCallback(async (enabled) => {
    const existing = localTracksRef.current.get('microphone')
    if (!existing) return
    if (existing.track) {
      existing.track.enabled = enabled
    }
    if (existing.publication) {
      if (enabled && typeof existing.publication.unmute === 'function') {
        await existing.publication.unmute().catch(() => {})
      } else if (!enabled && typeof existing.publication.mute === 'function') {
        await existing.publication.mute().catch(() => {})
      }
    }
  }, [])

  const refreshRemoteTracks = useCallback(async () => {
    const room = roomRef.current
    if (!room) return
    try {
      const LiveKit = await getLiveKitClient()
      room.remoteParticipants.forEach((participant) => {
        participant.trackPublications.forEach((publication) => {
          if (publication.track) {
            remoteTracksRef.current.set(publication.trackSid, {
              track: publication.track,
              participantIdentity: participant.identity,
              kind: publication.track.kind,
              isScreenShare: isScreenPublication(publication, LiveKit),
              muted: Boolean(publication.isMuted)
            })
          } else if (typeof publication.setSubscribed === 'function' && !publication.isSubscribed) {
            try { publication.setSubscribed(true) } catch {}
          }
        })
      })
      updateRemoteStreams()
      syncRemoteCameraStates(room)
    } catch {}
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false
      cleanupRoom()
      stopLocalStream()
    }
  }, [])

  return {
    localStream,
    localScreenStream,
    remoteStreams,
    remoteCameraStates,
    activeSpeakerIds,
    liveKitError,
    isConnected,
    connectionStatus,
    tokenLoading,
    demoMode,
    startLiveKit,
    stopLiveKit,
    toggleMicrophone,
    toggleCamera,
    syncCameraStream,
    syncMicEnabled,
    startScreenShare,
    stopScreenShare,
    refreshRemoteTracks,
  }
}
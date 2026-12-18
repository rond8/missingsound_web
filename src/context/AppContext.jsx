import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { prepareRewarded, showRewarded, showRewardedForBoost, showBanner, hideBanner } from '../lib/adMob'
import {
  appendLocalPracticeLog,
  computeVocalStats,
  isUuid,
  localDateKey,
  mapDbLesson,
  mergeVocalLogs,
  normalizeLog,
  readLocalPracticeLogs,
  readLocalVocalProfile,
  removeLocalPracticeLog,
  writeLocalVocalProfile
} from '../lib/vocal'

const AppContext = createContext(null)
const notifSupported = typeof window !== 'undefined' && 'Notification' in window

function normalizeProfile(row) {
  if (!row) return row
  return {
    id: row.id,
    name: row.name,
    location: row.location,
    experience: row.experience,
    instruments: row.instruments || [],
    genres: row.genres || [],
    musicalInfluences: row.musical_influences || [],
    lookingFor: row.looking_for,
    bio: row.bio,
    swatch: row.swatch,
    avatarUrl: row.avatar_url || null,
    birthday: row.birthday || '',
    latitude: row.latitude || null,
    longitude: row.longitude || null,
    coins: row.coins || 0,
    points: row.recommend_points || 0,
    lastRewardAt: row.last_reward_at || null,
    hasSeenTutorial: row.has_seen_tutorial || false,
    isVerified: row.is_verified || false,
    role: row.role || 'user',
    accountType: row.account_type || 'Band Member',
    services: row.services || [],
    catalog: row.catalog || [],
    openForClients: row.open_for_clients || false,
    referralCode: row.referral_code || null,
    referredBy: row.referred_by || null,
    practiceDays: row.practice_days || [],
    gcashNumber: row.gcash_number || '',
    vocalRangeLow: row.vocal_range_low ?? null,
    vocalRangeHigh: row.vocal_range_high ?? null,
    voiceType: row.voice_type || null,
    vocalStreak: row.vocal_streak || 0,
    vocalBadges: row.vocal_badges || [],
    lastVocalPractice: row.last_vocal_practice || null,
    spotifyUrl: row.spotify_url || '',
    facebookUrl: row.facebook_url || '',
    instagramUrl: row.instagram_url || '',
    youtubeUrl: row.youtube_url || '',
    soundcloudUrl: row.soundcloud_url || ''
  }
}

export function AppProvider({ children }) {
  const [sessionLoading, setSessionLoading] = useState(true)
  const [session, setSession] = useState(null)

  const [profile, setProfileState] = useState(null)
  const [profileLoading, setProfileLoading] = useState(true)

  const [musicians, setMusicians] = useState([])
  const [musiciansLoading, setMusiciansLoading] = useState(true)
  const [swipesMap, setSwipesMap] = useState({}) // { [otherId]: 'liked' | 'passed' }
  const [matches, setMatches] = useState([]) // [{ id, otherProfile, createdAt }]
  const [matchesLoading, setMatchesLoading] = useState(true)
  const [gigs, setGigs] = useState([])
  const [gigsLoading, setGigsLoading] = useState(true)
  const [gearListings, setGearListings] = useState([])
  const [gearLoading, setGearLoading] = useState(true)
  const [beats, setBeats] = useState([])
  const [beatsLoading, setBeatsLoading] = useState(true)
  const [splits, setSplits] = useState([])
  const [splitsLoading, setSplitsLoading] = useState(true)
  const [tutorials, setTutorials] = useState([])
  const [tutorialsLoading, setTutorialsLoading] = useState(true)
  const [applications, setApplications] = useState({}) // { [gigId]: true }
  const [notifications, setNotifications] = useState([])
  const [notifPermission, setNotifPermission] = useState(() =>
    notifSupported ? Notification.permission : 'unsupported'
  )
  const [matchToast, setMatchToast] = useState(null)
  const [billboard, setBillboard] = useState(null)
  const [events, setEvents] = useState([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [awardCategories, setAwardCategories] = useState([])
  const [awardsLoading, setAwardsLoading] = useState(true)

  const notifChannelRef = useRef(null)
  const userId = session?.user?.id || null

  // ---- Auth bootstrap -------------------------------------------------
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSessionLoading(false)
      return
    }

    // Safety timeout to prevent infinite black screen
    const safetyTimeout = setTimeout(() => {
      setSessionLoading(false)
    }, 5000)

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) console.error('Failed to restore session', error)
        setSession(data?.session || null)
      })
      .catch((error) => {
        console.error('Failed to restore session', error)
        setSession(null)
      })
      .finally(() => {
        clearTimeout(safetyTimeout)
        setSessionLoading(false)
      })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => {
      clearTimeout(safetyTimeout)
      sub.subscription.unsubscribe()
    }
  }, [])

  // ---- Load / clear profile when auth state changes --------------------
  useEffect(() => {
    if (!userId) {
      setProfileState(null)
      setProfileLoading(false)
      setMusicians([])
      setSwipesMap({})
      setMatches([])
      setGigs([])
      setGearListings([])
      setBeats([])
      setSplits([])
      setTutorials([])
      setApplications({})
      setNotifications([])
      setEvents([])
      setEventsLoading(false)
      setAwardCategories([])
      setAwardsLoading(false)
      return
    }
    let cancelled = false
    setProfileLoading(true)
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) console.error('Failed to load profile', error)
        setProfileState(normalizeProfile(data))
        setProfileLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  // ---- Once we have a profile, load everything else ---------------------
  useEffect(() => {
    if (!userId || !profile) return
    refreshMusicians()
    fetchMatches()
    fetchGigs()
    fetchGearListings()
    fetchBeats()
    fetchSplits()
    fetchTutorials()
    fetchApplications()
    fetchNotifications()
    fetchBillboard()
    fetchEvents()
    fetchAwards()

    // Check daily reward availability
    const last = profile.lastRewardAt ? new Date(profile.lastRewardAt) : null
    if (!last || (new Date() - last) > 24 * 60 * 60 * 1000) {
      // Small visual hint or log for now, as matchToast might be annoying on every load
      console.log("Daily coins available!")
    }

    if (notifChannelRef.current) {
      supabase.removeChannel(notifChannelRef.current)
    }
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          const n = payload.new
          setNotifications((prev) => [n, ...prev].slice(0, 50))
          if (n.type === 'match') {
            fetchMatches()
            const title = n.title || 'New match!'
            setMatchToast(title)
            setTimeout(() => setMatchToast(null), 3200)
          }
          if (notifSupported && Notification.permission === 'granted' && document.hidden) {
            try {
              new Notification(n.title, { body: n.body || '' })
            } catch (err) {
              console.error('Notification failed', err)
            }
          }
        }
      )
      .subscribe()
    notifChannelRef.current = channel

    return () => {
      supabase.removeChannel(channel)
      notifChannelRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, profile])

  // ---- Data fetchers -----------------------------------------------------
  async function refreshMusicians() {
    if (!userId) return
    setMusiciansLoading(true)
    const [
      { data: others, error: profErr },
      { data: mine, error: swipeErr },
      { data: blocks, error: blockErr }
    ] = await Promise.all([
      supabase.from('profiles').select('*').neq('id', userId),
      supabase.from('swipes').select('swipee_id, direction').eq('swiper_id', userId),
      supabase.from('blocks').select('blocked_id').eq('blocker_id', userId)
    ])
    if (profErr) console.error('Failed to load musicians', profErr)
    if (swipeErr) console.error('Failed to load swipes', swipeErr)
    if (blockErr) console.error('Failed to load blocks', blockErr)

    const map = {}
    ;(mine || []).forEach((s) => {
      map[s.swipee_id] = s.direction
    })

    const blockedSet = new Set((blocks || []).map(b => b.blocked_id))

    // Algorithm: Score musicians based on matching instruments and genres
    const scored = (others || [])
      .filter(p => !blockedSet.has(p.id))
      .map(p => {
        let score = 0

        // Match instruments
        const matchingInstr = (p.instruments || []).filter(i => (profile?.instruments || []).includes(i))
        score += matchingInstr.length * 20

        // Match genres
        const matchingGenres = (p.genres || []).filter(g => (profile?.genres || []).includes(g))
        score += matchingGenres.length * 15

        // Same location bonus
        if (p.location === profile?.location) score += 30

        return { ...normalizeProfile(p), score }
      })
      .sort((a, b) => b.score - a.score)

    setSwipesMap(map)
    setMusicians(scored)
    setMusiciansLoading(false)
  }

  async function fetchMatches() {
    if (!userId) return
    setMatchesLoading(true)
    const { data: rows, error } = await supabase
      .from('matches')
      .select('*')
      .or(`user_a.eq.${userId},user_b.eq.${userId}`)
      .order('created_at', { ascending: false })
    if (error) {
      console.error('Failed to load matches', error)
      setMatchesLoading(false)
      return
    }
    const otherIds = (rows || []).map((r) => (r.user_a === userId ? r.user_b : r.user_a))
    let byId = {}
    if (otherIds.length > 0) {
      const { data: profs, error: profErr } = await supabase.from('profiles').select('*').in('id', otherIds)
      if (profErr) console.error('Failed to load match profiles', profErr)
      ;(profs || []).forEach((p) => {
        byId[p.id] = normalizeProfile(p)
      })
    }
    const merged = (rows || [])
      .map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        otherProfile: byId[r.user_a === userId ? r.user_b : r.user_a]
      }))
      .filter((m) => m.otherProfile)
    setMatches(merged)
    setMatchesLoading(false)
  }

  async function fetchGigs() {
    setGigsLoading(true)
    const { data, error } = await supabase
      .from('gigs')
      .select('*, poster:profiles(name,latitude,longitude)')
      .order('created_at', { ascending: false })
    if (error) {
      console.error('Failed to load gigs', error)
      setGigsLoading(false)
      return
    }
    setGigs(
      (data || [])
        .map((g) => ({
          id: g.id,
          title: g.title,
          instrumentNeeded: g.instrument_needed,
          genres: g.genres || [],
          location: g.location,
          commitment: g.commitment,
          description: g.description,
          postedBy: g.poster?.name || 'Unknown',
          postedById: g.posted_by,
          latitude: g.poster?.latitude || null,
          longitude: g.poster?.longitude || null,
          postedAgo: timeAgoShort(g.created_at),
          featured: g.is_featured || false,
          boosted: g.boost_expires_at ? new Date(g.boost_expires_at) > new Date() : false,
          boostExpiresAt: g.boost_expires_at || null
        }))
        // Boosted gigs float to the top while the boost is live
        .sort((a, b) => Number(b.boosted || false) - Number(a.boosted || false))
    )
    setGigsLoading(false)
  }

  // ---- Gear Exchange (buy / sell / trade instruments) --------------------
  function normalizeGear(g) {
    return {
      id: g.id,
      title: g.title,
      category: g.category,
      condition: g.condition,
      listingType: g.listing_type,
      price: g.price != null ? Number(g.price) : null,
      tradeFor: g.trade_for,
      location: g.location,
      description: g.description,
      photoUrl: g.photo_url || null,
      isSold: !!g.is_sold,
      sellerId: g.seller_id,
      sellerName: g.seller?.name || 'Unknown',
      sellerAvatar: g.seller?.avatar_url || null,
      sellerSwatch: g.seller?.swatch || null,
      postedAgo: timeAgoShort(g.created_at),
      createdAt: g.created_at
    }
  }

  async function fetchGearListings() {
    setGearLoading(true)
    try {
      const { data, error } = await supabase
        .from('gear_listings')
        .select('*, seller:profiles(name,avatar_url,swatch)')
        .order('created_at', { ascending: false })
      if (error) {
        console.error('Failed to load gear listings', error)
        setGearLoading(false)
        return
      }
      setGearListings(
        (data || [])
          .map(normalizeGear)
          .sort((a, b) => Number(a.isSold) - Number(b.isSold))
      )
    } catch (err) {
      // Table may not exist yet in existing Supabase projects — run the
      // gear_listings SQL from supabase/schema.sql, then refresh.
      console.error('Failed to load gear listings', err)
    } finally {
      setGearLoading(false)
    }
  }

  async function postGearListing(fields) {
    if (!userId) return null
    const { data, error } = await supabase
      .from('gear_listings')
      .insert({
        seller_id: userId,
        title: fields.title,
        category: fields.category,
        condition: fields.condition,
        listing_type: fields.listingType,
        price: fields.price ?? null,
        trade_for: fields.tradeFor || null,
        location: fields.location || null,
        description: fields.description || null,
        photo_url: fields.photoUrl || null
      })
      .select()
      .single()
    if (error) {
      console.error('Failed to post gear listing', error)
      return null
    }
    await fetchGearListings()
    return data.id
  }

  async function markGearSold(listingId, sold) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase
      .from('gear_listings')
      .update({ is_sold: sold })
      .eq('id', listingId)
      .eq('seller_id', userId)
    if (error) {
      console.error('Failed to update listing', error)
      return { error }
    }
    setGearListings((prev) => prev.map((g) => (g.id === listingId ? { ...g, isSold: sold } : g)))
    return { error: null }
  }

  async function deleteGearListing(listingId) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase.from('gear_listings').delete().eq('id', listingId).eq('seller_id', userId)
    if (error) {
      console.error('Failed to delete listing', error)
      return { error }
    }
    setGearListings((prev) => prev.filter((g) => g.id !== listingId))
    return { error: null }
  }

  async function expressGearInterest(listing) {
    if (!userId || !listing) return { error: 'Not logged in' }
    if (listing.sellerId === userId) return { error: 'This is your listing.' }
    const { error } = await supabase.from('notifications').insert({
      user_id: listing.sellerId,
      title: `🎸 Someone wants your ${listing.title}!`,
      body: `${profile?.name || 'Someone'} is interested in your listing${listing.price != null ? ` (₱${Number(listing.price).toLocaleString()})` : ''}. Check it out and chat to arrange a meet-up.`,
      type: 'gear_interest',
      link: `/gear/${listing.id}`
    })
    if (error) {
      console.error('Failed to send interest', error)
      return { error: error.message }
    }
    return { success: true }
  }

  // ---- Producer beats -------------------------------------------------------
  function normalizeBeat(b) {
    return {
      id: b.id,
      title: b.title,
      genre: b.genre,
      bpm: b.bpm,
      mood: b.mood,
      priceLease: b.price_lease != null ? Number(b.price_lease) : null,
      priceExclusive: b.price_exclusive != null ? Number(b.price_exclusive) : null,
      audioUrl: b.audio_url || null,
      coverUrl: b.cover_url || null,
      isSold: !!b.is_sold,
      producerId: b.producer_id,
      producerName: b.producer?.name || 'Unknown',
      producerAvatar: b.producer?.avatar_url || null,
      producerSwatch: b.producer?.swatch || null,
      postedAgo: timeAgoShort(b.created_at),
      createdAt: b.created_at
    }
  }

  async function fetchBeats() {
    setBeatsLoading(true)
    try {
      const { data, error } = await supabase
        .from('producer_beats')
        .select('*, producer:profiles(name,avatar_url,swatch)')
        .order('created_at', { ascending: false })
      if (error) {
        console.error('Failed to load beats', error)
        setBeatsLoading(false)
        return
      }
      setBeats((data || []).map(normalizeBeat).sort((a, b) => Number(a.isSold) - Number(b.isSold)))
    } catch (err) {
      console.error('Failed to load beats', err)
    } finally {
      setBeatsLoading(false)
    }
  }

  async function postBeat(fields) {
    if (!userId) return null
    const { data, error } = await supabase
      .from('producer_beats')
      .insert({
        producer_id: userId,
        title: fields.title,
        genre: fields.genre || null,
        bpm: fields.bpm ? Math.round(Number(fields.bpm)) : null,
        mood: fields.mood || null,
        price_lease: fields.priceLease ?? null,
        price_exclusive: fields.priceExclusive ?? null,
        audio_url: fields.audioUrl || null,
        cover_url: fields.coverUrl || null
      })
      .select()
      .single()
    if (error) {
      console.error('Failed to post beat', error)
      return null
    }
    await fetchBeats()
    return data.id
  }

  async function markBeatSold(beatId, sold) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase
      .from('producer_beats')
      .update({ is_sold: sold })
      .eq('id', beatId)
      .eq('producer_id', userId)
    if (error) {
      console.error('Failed to update beat', error)
      return { error }
    }
    setBeats((prev) => prev.map((b) => (b.id === beatId ? { ...b, isSold: sold } : b)))
    return { error: null }
  }

  async function deleteBeat(beatId) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase.from('producer_beats').delete().eq('id', beatId).eq('producer_id', userId)
    if (error) {
      console.error('Failed to delete beat', error)
      return { error }
    }
    setBeats((prev) => prev.filter((b) => b.id !== beatId))
    return { error: null }
  }

  async function expressBeatInterest(beat) {
    if (!userId || !beat) return { error: 'Not logged in' }
    if (beat.producerId === userId) return { error: 'This is your beat.' }
    const { error } = await supabase.from('notifications').insert({
      user_id: beat.producerId,
      title: `🎵 Someone wants your beat "${beat.title}"!`,
      body: `${profile?.name || 'Someone'} is interested${beat.priceLease != null ? ` (lease: ₱${Number(beat.priceLease).toLocaleString()})` : ''}${beat.priceExclusive != null ? ` / exclusive: ₱${Number(beat.priceExclusive).toLocaleString()}` : ''}.`,
      type: 'beat_interest',
      link: `/beats/${beat.id}`
    })
    if (error) {
      console.error('Failed to send beat interest', error)
      return { error: error.message }
    }
    return { success: true }
  }

  // ---- Songwriter split sheets ----------------------------------------------
  function normalizeSplit(s) {
    return {
      id: s.id,
      title: s.title,
      genre: s.genre,
      splits: s.splits || [],
      agreedAt: s.agreed_at,
      createdAt: s.created_at
    }
  }

  async function fetchSplits() {
    setSplitsLoading(true)
    try {
      const { data, error } = await supabase
        .from('song_splits')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) {
        console.error('Failed to load splits', error)
        setSplitsLoading(false)
        return
      }
      setSplits((data || []).map(normalizeSplit))
    } catch (err) {
      console.error('Failed to load splits', err)
    } finally {
      setSplitsLoading(false)
    }
  }

  async function createSplit(fields) {
    if (!userId) return null
    const total = (fields.splits || []).reduce((a, b) => a + Number(b.percent || 0), 0)
    if (Math.abs(total - 100) > 0.01) return { error: 'Splits must total exactly 100%' }
    const { data, error } = await supabase
      .from('song_splits')
      .insert({
        songwriter_id: userId,
        title: fields.title,
        genre: fields.genre || null,
        splits: fields.splits || []
      })
      .select()
      .single()
    if (error) {
      console.error('Failed to create split sheet', error)
      return null
    }
    await fetchSplits()
    return data.id
  }

  async function updateSplit(splitId, fields) {
    if (!userId) return { error: new Error('Not signed in') }
    const total = (fields.splits || []).reduce((a, b) => a + Number(b.percent || 0), 0)
    if (Math.abs(total - 100) > 0.01) return { error: 'Splits must total exactly 100%' }
    const { error } = await supabase
      .from('song_splits')
      .update({ title: fields.title, genre: fields.genre || null, splits: fields.splits || [] })
      .eq('id', splitId)
      .eq('songwriter_id', userId)
    if (error) {
      console.error('Failed to update split sheet', error)
      return { error }
    }
    await fetchSplits()
    return { error: null }
  }

  async function deleteSplit(splitId) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase.from('song_splits').delete().eq('id', splitId).eq('songwriter_id', userId)
    if (error) {
      console.error('Failed to delete split sheet', error)
      return { error }
    }
    setSplits((prev) => prev.filter((s) => s.id !== splitId))
    return { error: null }
  }

  // ---- Tutorials ------------------------------------------------------------
  function normalizeTutorial(t) {
    return {
      id: t.id,
      title: t.title,
      type: t.type,
      url: t.url,
      category: t.category,
      description: t.description,
      thumbnailUrl: t.thumbnail_url,
      createdBy: t.created_by,
      createdAt: t.created_at,
      updatedAt: t.updated_at
    }
  }

  async function fetchTutorials() {
    setTutorialsLoading(true)
    try {
      const { data, error } = await supabase
        .from('tutorials')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) {
        console.error('Failed to load tutorials', error)
        setTutorialsLoading(false)
        return
      }
      setTutorials((data || []).map(normalizeTutorial))
    } catch (err) {
      console.error('Failed to load tutorials', err)
    } finally {
      setTutorialsLoading(false)
    }
  }

  async function createTutorial(fields) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase.from('tutorials').insert({
      title: fields.title,
      type: fields.type,
      url: fields.url,
      category: fields.category || null,
      description: fields.description || null,
      thumbnail_url: fields.thumbnailUrl || null,
      created_by: userId
    })
    if (error) {
      console.error('Failed to create tutorial', error)
      return { error }
    }
    await fetchTutorials()
    return { error: null }
  }

  async function updateTutorial(tutorialId, fields) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase
      .from('tutorials')
      .update({
        title: fields.title,
        type: fields.type,
        url: fields.url,
        category: fields.category || null,
        description: fields.description || null,
        thumbnail_url: fields.thumbnailUrl || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', tutorialId)
    if (error) {
      console.error('Failed to update tutorial', error)
      return { error }
    }
    await fetchTutorials()
    return { error: null }
  }

  async function deleteTutorial(tutorialId) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase.from('tutorials').delete().eq('id', tutorialId)
    if (error) {
      console.error('Failed to delete tutorial', error)
      return { error }
    }
    setTutorials((prev) => prev.filter((t) => t.id !== tutorialId))
    return { error: null }
  }

  async function fetchApplications() {
    if (!userId) return
    const { data, error } = await supabase
      .from('gig_applications')
      .select('gig_id')
      .eq('applicant_id', userId)
    if (error) {
      console.error('Failed to load applications', error)
      return
    }
    const map = {}
    ;(data || []).forEach((a) => {
      map[a.gig_id] = true
    })
    setApplications(map)
  }

  async function fetchNotifications() {
    if (!userId) return
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) {
      console.error('Failed to load notifications', error)
      return
    }
    setNotifications(data || [])
  }

  // ---- Actions -------------------------------------------------------------
  async function signUp(email, password) {
    const { error } = await supabase.auth.signUp({ email, password })
    return { error }
  }

  async function signIn(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error }
  }

  async function sendPasswordReset(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`
    })
    return { error }
  }

  async function signOut() {
    await supabase.auth.signOut()
  }

  async function deleteAccount() {
    if (!userId) return { error: 'Not signed in' }

    // In a real production app with RLS, you'd trigger a Supabase Edge Function
    // to handle the deletion of auth.users and all related data.
    // For this implementation, we delete the profile and related public data.

    try {
      // 1. Delete samples (storage files should be handled via database triggers or manually)
      const { data: samples } = await supabase.from('samples').select('url').eq('user_id', userId)

      // 2. Delete public database records (cascading deletes usually handle this if configured)
      const { error: profileErr } = await supabase.from('profiles').delete().eq('id', userId)
      if (profileErr) throw profileErr

      // 3. Sign out
      await signOut()
      return { success: true }
    } catch (err) {
      console.error('Delete account error:', err)
      return { error: err.message }
    }
  }

  async function setProfile(fields) {
    if (!userId) return { error: new Error('Not signed in') }
    const row = {
      id: userId,
      name: fields.name,
      location: fields.location,
      experience: fields.experience,
      instruments: fields.instruments,
      genres: fields.genres,
      musical_influences: (fields.musicalInfluences !== undefined ? fields.musicalInfluences : profile?.musicalInfluences || [])
        .map((name) => String(name || '').trim()).filter(Boolean).slice(0, 3),
      looking_for: fields.lookingFor,
      bio: fields.bio,
      swatch: fields.swatch || profile?.swatch || '#C1443C',
      avatar_url: fields.avatarUrl !== undefined ? fields.avatarUrl : profile?.avatarUrl || null,
      birthday: fields.birthday,
      latitude: fields.latitude,
      longitude: fields.longitude,
      account_type: fields.accountType !== undefined ? fields.accountType : profile?.accountType || 'Band Member',
      spotify_url: fields.spotifyUrl !== undefined ? fields.spotifyUrl : profile?.spotifyUrl || '',
      facebook_url: fields.facebookUrl !== undefined ? fields.facebookUrl : profile?.facebookUrl || '',
      instagram_url: fields.instagramUrl !== undefined ? fields.instagramUrl : profile?.instagramUrl || '',
      youtube_url: fields.youtubeUrl !== undefined ? fields.youtubeUrl : profile?.youtubeUrl || '',
      soundcloud_url: fields.soundcloudUrl !== undefined ? fields.soundcloudUrl : profile?.soundcloudUrl || '',
      services: fields.services !== undefined ? fields.services : profile?.services || [],
      catalog: fields.catalog !== undefined ? fields.catalog : profile?.catalog || [],
      open_for_clients: fields.openForClients !== undefined ? fields.openForClients : profile?.openForClients || false,
      gcash_number: fields.gcashNumber !== undefined ? fields.gcashNumber : profile?.gcashNumber || ''
    }
    let attempt = { ...row }
    for (let i = 0; i < 5; i++) {
      const { data, error } = await supabase.from('profiles').upsert(attempt).select().single()
      if (!error) {
        setProfileState(normalizeProfile(data))
        return { error: null }
      }
      console.error('Failed to save profile', error)
      // PostgREST schema cache can lag behind ALTER TABLE (PGRST204).
      // Strip unknown columns and retry so saves aren't blocked
      // while the API cache catches up. The user can re-save later.
      const missing = /Could not find the '(\w+)' column/i.exec(error.message || '')
      if (error.code === 'PGRST204' && missing?.[1] && attempt[missing[1]] !== undefined) {
        delete attempt[missing[1]]
        continue
      }
      return { error }
    }
    return { error: new Error('Could not save profile — please try again in a minute.') }
  }

  // Uploads a file to the "avatars" bucket under this user's own folder
  // and returns its public URL. Does NOT touch the profiles row — used
  // during onboarding, before a profile row exists yet.
  async function uploadAvatarFile(file) {
    if (!userId || !file) return { error: new Error('Missing file') }
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
    const path = `${userId}/avatar.${ext}`
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true, contentType: file.type })
    if (uploadError) {
      console.error('Failed to upload avatar', uploadError)
      return { error: uploadError }
    }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const url = `${data.publicUrl}?t=${Date.now()}` // cache-bust since the path is reused
    return { error: null, url }
  }

  // Uploads a new avatar AND saves it to the existing profiles row —
  // used from the Profile page, where a row already exists.
  async function uploadAvatar(file) {
    const { url, error } = await uploadAvatarFile(file)
    if (error) return { error }
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: url })
      .eq('id', userId)
    if (updateError) {
      console.error('Failed to save avatar url', updateError)
      return { error: updateError }
    }
    setProfileState((prev) => (prev ? { ...prev, avatarUrl: url } : prev))
    return { error: null, url }
  }

  async function swipe(id, direction) {
    if (!userId || swipesMap[id]) return { matched: false }
    setSwipesMap((prev) => ({ ...prev, [id]: direction }))
    const { error } = await supabase
      .from('swipes')
      .upsert(
        { swiper_id: userId, swipee_id: id, direction },
        { onConflict: 'swiper_id,swipee_id', ignoreDuplicates: true }
      )
    if (error) {
      console.error('Failed to record swipe', error)
      return { matched: false }
    }
    if (direction !== 'liked') return { matched: false }

    if (id !== userId) {
      await supabase.from('notifications').insert({
        user_id: id,
        title: 'New Profile Like! ❤️',
        body: `${profile?.name || 'Someone'} liked your profile on Discover.`,
        type: 'like_swipe',
        link: '/discover'
      })
    }

    const a = userId < id ? userId : id
    const b = userId < id ? id : userId
    const { data: matchRow } = await supabase
      .from('matches')
      .select('id')
      .eq('user_a', a)
      .eq('user_b', b)
      .maybeSingle()

    if (matchRow) {
      await fetchMatches()
      return { matched: true, matchId: matchRow.id }
    }
    return { matched: false }
  }

  async function sendMessage(matchId, text) {
    if (!userId) return
    const { error } = await supabase
      .from('messages')
      .insert({ match_id: matchId, sender_id: userId, text })
    if (error) console.error('Failed to send message', error)
  }

  async function sendVoiceMessage(matchId, audioBlob, durationSeconds) {
    if (!userId || !matchId || !audioBlob?.size) return { error: 'Voice recording is empty.' }
    const mimeType = audioBlob.type || 'audio/webm'
    const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm'
    const path = `${matchId}/${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`
    const { error: uploadError } = await supabase.storage.from('chat-voice').upload(path, audioBlob, {
      contentType: mimeType,
      cacheControl: '3600',
      upsert: false
    })
    if (uploadError) return { error: uploadError.message }
    const { error } = await supabase.from('messages').insert({
      match_id: matchId,
      sender_id: userId,
      text: '',
      audio_path: path,
      audio_duration: Math.max(1, Math.round(durationSeconds || 1))
    })
    if (error) {
      await supabase.storage.from('chat-voice').remove([path])
      return { error: error.message }
    }
    return { error: null }
  }

  async function fetchMessageReactions(messageIds) {
    if (!userId || !messageIds?.length) return {}
    const { data, error } = await supabase
      .from('message_reactions')
      .select('message_id, user_id, emoji')
      .in('message_id', messageIds)
    if (error) {
      console.error('Failed to load message reactions', error)
      return {}
    }
    const map = {}
    ;(data || []).forEach((r) => {
      if (!map[r.message_id]) map[r.message_id] = []
      map[r.message_id].push(r)
    })
    return map
  }

  async function toggleMessageReaction(messageId, emoji, hasReacted) {
    if (!userId) return
    if (hasReacted) {
      const { error } = await supabase
        .from('message_reactions')
        .delete()
        .eq('message_id', messageId)
        .eq('user_id', userId)
        .eq('emoji', emoji)
      if (error) console.error('Failed to remove reaction', error)
    } else {
      const { error } = await supabase
        .from('message_reactions')
        .upsert({ message_id: messageId, user_id: userId, emoji }, { onConflict: 'message_id,user_id,emoji', ignoreDuplicates: true })
      if (error) console.error('Failed to add reaction', error)
    }
  }

  async function postGig(gig) {
    if (!userId) return null
    const { data, error } = await supabase
      .from('gigs')
      .insert({
        posted_by: userId,
        title: gig.title,
        instrument_needed: gig.instrumentNeeded,
        genres: gig.genres,
        location: gig.location,
        commitment: gig.commitment,
        description: gig.description
      })
      .select()
      .single()
    if (error) {
      console.error('Failed to post gig', error)
      return null
    }
    await fetchGigs()
    return data.id
  }

  async function updateGig(gigId, gig) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase
      .from('gigs')
      .update({
        title: gig.title,
        instrument_needed: gig.instrumentNeeded,
        genres: gig.genres,
        location: gig.location,
        commitment: gig.commitment,
        description: gig.description
      })
      .eq('id', gigId)
      .eq('posted_by', userId)
    if (error) {
      console.error('Failed to update gig', error)
      return { error }
    }
    await fetchGigs()
    return { error: null }
  }

  async function deleteGig(gigId) {
    if (!userId) return { error: new Error('Not signed in') }
    const { error } = await supabase.from('gigs').delete().eq('id', gigId).eq('posted_by', userId)
    if (error) {
      console.error('Failed to delete gig', error)
      return { error }
    }
    setGigs((prev) => prev.filter((g) => g.id !== gigId))
    return { error: null }
  }

  async function applyToGig(gigId) {
    if (!userId) return { error: 'Not signed in' }
    const { error } = await supabase
      .from('gig_applications')
      .upsert(
        { gig_id: gigId, applicant_id: userId },
        { onConflict: 'gig_id,applicant_id', ignoreDuplicates: true }
      )
    if (error) {
      console.error('Failed to apply to gig', error)
      return { error: error.message }
    }
    setApplications((prev) => ({ ...prev, [gigId]: true }))
    return { success: true }
  }

  async function fetchGigApplicants(gigId) {
    if (!userId) return []
    const { data, error } = await supabase
      .from('gig_applications')
      .select('*, profiles:applicant_id(id, name, avatar_url, swatch, instruments, account_type)')
      .eq('gig_id', gigId)
      .order('created_at', { ascending: false })
    if (error) {
      console.error('Failed to load applicants', error)
      return []
    }
    return (data || []).map((a) => ({
      ...a,
      applicant: a.profiles ? normalizeProfile(a.profiles) : null
    }))
  }

  async function requestNotificationPermission() {
    if (!notifSupported) return 'unsupported'
    const result = await Notification.requestPermission()
    setNotifPermission(result)
    return result
  }

  async function markNotificationRead(id) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
    const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id)
    if (error) console.error('Failed to mark notification read', error)
  }

  async function markAllNotificationsRead() {
    if (!userId) return
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', userId)
      .eq('read', false)
    if (error) console.error('Failed to mark notifications read', error)
  }

  // ---- Audio Feed Actions --------------------------------------------------
  async function fetchAllSamples() {
    const { data, error } = await supabase
      .from('samples')
      .select('*, profiles(name, swatch, avatar_url, is_verified, account_type), sample_likes(user_id)')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching samples:', error)
      return []
    }

    // Get follow status for all authors if logged in
    let followingIds = new Set()
    if (userId) {
      const { data: follows } = await supabase.from('follows').select('following_id').eq('follower_id', userId)
      if (follows) follows.forEach(f => followingIds.add(f.following_id))
    }

    // Comment totals per sample (so counts are correct before opening comments)
    let commentCounts = {}
    const ids = (data || []).map((s) => s.id)
    if (ids.length > 0) {
      const { data: cmts } = await supabase.from('sample_comments').select('sample_id').in('sample_id', ids)
      ;(cmts || []).forEach((c) => {
        commentCounts[c.sample_id] = (commentCounts[c.sample_id] || 0) + 1
      })
    }

    return (data || []).map(s => ({
      ...s,
      author: normalizeProfile(s.profiles),
      likedByMe: s.sample_likes?.some(l => l.user_id === userId),
      likeCount: s.sample_likes?.length || 0,
      commentCount: commentCounts[s.id] || 0,
      isFollowingAuthor: followingIds.has(s.user_id)
    }))
  }

  async function toggleLikeSample(sampleId, currentlyLiked, authorId) {
    if (!userId) return
    if (currentlyLiked) {
      await supabase.from('sample_likes').delete().eq('sample_id', sampleId).eq('user_id', userId)
    } else {
      await supabase.from('sample_likes').insert({ sample_id: sampleId, user_id: userId })
      // +5 recommend points are awarded by the on_sample_like_insert
      // SQL trigger — no app-side update (avoids double counting).
      if (authorId && authorId !== userId) {
        await supabase.from('notifications').insert({
          user_id: authorId,
          title: 'New Like! ❤️',
          body: `${profile?.name || 'Someone'} liked your audio sample.`,
          type: 'like',
          link: '/feed'
        })
      }
    }
  }

  async function megaLike(sampleId, authorId) {
    if (!userId || !profile || profile.coins < 10) return { error: 'Not enough coins' }

    // Spend 10 coins
    const newCoins = profile.coins - 10
    const { error: coinErr } = await supabase.from('profiles').update({ coins: newCoins }).eq('id', userId)
    if (coinErr) return { error: coinErr.message }
    setProfileState(prev => ({ ...prev, coins: newCoins }))

    // Insert regular like if not exists
    await supabase.from('sample_likes').upsert({ sample_id: sampleId, user_id: userId }, { onConflict: 'sample_id,user_id' })

    // Award 20 bonus points to author (the like-row upsert fires the
    // SQL trigger for +5, keeping the 25-point mega total for fresh likes)
    if (authorId && authorId !== userId) {
      const { data: authorProf } = await supabase.from('profiles').select('recommend_points').eq('id', authorId).single()
      if (authorProf) {
        await supabase.from('profiles').update({ recommend_points: (authorProf.recommend_points || 0) + 20 }).eq('id', authorId)
      }
      await supabase.from('notifications').insert({
        user_id: authorId,
        title: 'MEGA LIKE! 🚀❤️',
        body: `${profile?.name || 'Someone'} Mega Liked your audio sample!`,
        type: 'like',
        link: '/feed'
      })
    }
    return { success: true }
  }

  async function givePointsToMatch(targetUserId, coinAmount) {
    if (!userId || !profile || profile.coins < coinAmount) return { error: 'Not enough coins' }

    // Spend coins
    const newCoins = profile.coins - coinAmount
    const { error: coinErr } = await supabase.from('profiles').update({ coins: newCoins }).eq('id', userId)
    if (coinErr) return { error: coinErr.message }
    setProfileState(prev => ({ ...prev, coins: newCoins }))

    // Give points to target (Increased: 1 coin = 2 points)
    const pointsToGive = coinAmount * 2
    const { data: targetProf } = await supabase.from('profiles').select('recommend_points').eq('id', targetUserId).single()
    if (targetProf) {
      await supabase.from('profiles').update({ recommend_points: (targetProf.recommend_points || 0) + pointsToGive }).eq('id', targetUserId)
    }

    // Notify target
    await supabase.from('notifications').insert({
      user_id: targetUserId,
      title: 'Recommend Boost! 🚀',
      body: `A match gave you ${pointsToGive} recommend points!`,
      type: 'points'
    })

    return { success: true }
  }

  async function toggleFollowUser(targetUserId, currentlyFollowing) {
    if (!userId || userId === targetUserId) return
    if (currentlyFollowing) {
      await supabase.from('follows').delete().eq('follower_id', userId).eq('following_id', targetUserId)
    } else {
      await supabase.from('follows').insert({ follower_id: userId, following_id: targetUserId })
    }
  }

  async function isFollowingUser(targetUserId) {
    if (!userId) return false
    const { data } = await supabase
      .from('follows')
      .select('*')
      .eq('follower_id', userId)
      .eq('following_id', targetUserId)
      .maybeSingle()
    return !!data
  }

  async function addCommentToSample(sampleId, text, parentId = null) {
    if (!userId || !text.trim()) return null

    const payload = {
      sample_id: sampleId,
      user_id: userId,
      text
    }

    if (parentId) {
      payload.parent_id = parentId
    }

    const { data, error } = await supabase
      .from('sample_comments')
      .insert(payload)
      .select('*, profiles(name, swatch, avatar_url)')
      .single()

    if (error) {
      console.error('Error adding comment:', error)
      return null
    }
    return { ...data, author: normalizeProfile(data.profiles) }
  }

  async function fetchCommentsForSample(sampleId) {
    const { data, error } = await supabase
      .from('sample_comments')
      .select('*, profiles(name, swatch, avatar_url), comment_likes(user_id)')
      .eq('sample_id', sampleId)
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Error fetching comments:', error)
      return []
    }
    return (data || []).map(c => ({
      ...c,
      author: normalizeProfile(c.profiles),
      likedByMe: c.comment_likes?.some(l => l.user_id === userId),
      likeCount: c.comment_likes?.length || 0
    }))
  }

  async function toggleLikeComment(commentId, currentlyLiked) {
    if (!userId) return
    if (currentlyLiked) {
      await supabase.from('comment_likes').delete().eq('comment_id', commentId).eq('user_id', userId)
    } else {
      await supabase.from('comment_likes').insert({ comment_id: commentId, user_id: userId })
    }
  }

  async function deleteComment(commentId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase.from('sample_comments').delete().eq('id', commentId).eq('user_id', userId)
    if (error) return { error: error.message }
    return { success: true }
  }

  async function fetchProfileById(id) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error) {
      console.error('Error fetching profile:', error)
      return null
    }
    return normalizeProfile(data)
  }

  async function fetchSamplesByUserId(id) {
    const { data, error } = await supabase
      .from('samples')
      .select('*')
      .eq('user_id', id)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching user samples:', error)
      return []
    }
    return data || []
  }

  async function fetchUserStats(targetUserId) {
    const [followersResult, samplesResult] = await Promise.all([
      supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_id', targetUserId),
      supabase
        .from('samples')
        .select('id')
        .eq('user_id', targetUserId)
    ])

    const sampleIds = (samplesResult.data || []).map(s => s.id)
    let totalLikes = 0

    if (sampleIds.length > 0) {
      const { count } = await supabase
        .from('sample_likes')
        .select('*', { count: 'exact', head: true })
        .in('sample_id', sampleIds)
      totalLikes = count || 0
    }

    return {
      followers: followersResult.count || 0,
      likes: totalLikes
    }
  }

  async function useMegaphone(message) {
    if (!userId || !profile || profile.coins < 10) return { error: 'Not enough coins' }
    if (!message.trim()) return { error: 'Message cannot be empty' }

    // Spend 10 coins
    const newCoins = profile.coins - 10
    const { error: coinErr } = await supabase.from('profiles').update({ coins: newCoins }).eq('id', userId)
    if (coinErr) return { error: coinErr.message }
    setProfileState(prev => ({ ...prev, coins: newCoins }))

    // Get all users
    const { data: allUsers } = await supabase.from('profiles').select('id').neq('id', userId)

    if (allUsers && allUsers.length > 0) {
      const notifs = allUsers.map(u => ({
        user_id: u.id,
        title: `📢 Megaphone: ${profile.name}`,
        body: message,
        type: 'megaphone'
      }))
      await supabase.from('notifications').insert(notifs)
    }

    return { success: true }
  }

  async function fetchBillboard() {
    const { data, error } = await supabase
      .from('billboard')
      .select('*, profiles(name, avatar_url)')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (data) {
      setBillboard({
        ...data,
        author: normalizeProfile(data.profiles)
      })
    }
  }

  async function purchaseBillboard(imageFile, link) {
    if (!userId || !profile || profile.coins < 20) return { error: 'Not enough coins (20 needed)' }

    // Spend 20 coins
    const newCoins = profile.coins - 20
    const { error: coinErr } = await supabase.from('profiles').update({ coins: newCoins }).eq('id', userId)
    if (coinErr) return { error: coinErr.message }
    setProfileState(prev => ({ ...prev, coins: newCoins }))

    // Upload image
    const ext = imageFile.name.split('.').pop()
    const path = `${userId}/billboard_${Date.now()}.${ext}`
    const { error: uploadError } = await supabase.storage.from('samples').upload(path, imageFile)
    if (uploadError) return { error: uploadError.message }

    const { data: urlData } = supabase.storage.from('samples').getPublicUrl(path)
    const imageUrl = urlData.publicUrl

    // Insert to billboard table
    const { error: dbErr } = await supabase.from('billboard').insert({
      user_id: userId,
      image_url: imageUrl,
      link: link
    })

    if (dbErr) return { error: dbErr.message }

    await fetchBillboard()
    return { success: true }
  }

  async function watchAdForCoins() {
    if (!userId) return { error: 'Not signed in' }
    try {
      await prepareRewarded()
      const reward = await showRewarded()

      if (reward) {
        const newCoins = (profile?.coins || 0) + 5
        const { error } = await supabase
          .from('profiles')
          .update({ coins: newCoins })
          .eq('id', userId)

        if (!error) {
          setProfileState(prev => ({ ...prev, coins: newCoins }))
          setMatchToast('Ad Reward: +5 Coins! 🪙')
          setTimeout(() => setMatchToast(null), 3200)
          return { success: true }
        } else {
          return { error: error.message }
        }
      }
      return { error: 'Ad skipped or failed' }
    } catch (err) {
      console.error('AdMob Error:', err)
      return { error: 'Could not load advertisement' }
    }
  }

  async function boostArtistWithAd(targetArtistId) {
    if (!userId) return { error: 'Sign in to boost an artist.' }
    if (!targetArtistId) return { error: 'Artist not found.' }
    if (targetArtistId === userId) return { error: 'You cannot boost your own artist profile.' }

    try {
      // boost_artist_with_ad is called ONLY inside the AdMob Rewarded event.
      const result = await showRewardedForBoost(async () => {
        const { data, error } = await supabase.rpc('boost_artist_with_ad', {
          target_artist_id: targetArtistId
        })
        if (error) throw error
        return data
      })

      if (!result) {
        return { error: 'Rewarded ads are only available in the Missing Sound Android app.' }
      }

      return { success: true, ...result }
    } catch (err) {
      console.error('Rewarded boost error:', err)
      return { error: err?.message || 'Could not complete the ad boost.' }
    }
  }

  async function fetchSeasonOverview() {
    const { data, error } = await supabase.rpc('season_overview')
    if (error) {
      console.warn('Season overview unavailable (run supabase_artist_boost_schema.sql):', error.message)
      return null
    }
    return data
  }

  async function fetchArtistRewards(artistId = null) {
    const { data, error } = await supabase.rpc('artist_rewards', {
      target_artist_id: artistId || null
    })
    if (error) {
      console.warn('Artist rewards unavailable (run supabase_artist_boost_schema.sql):', error.message)
      return null
    }
    return data
  }

  async function fetchDailyBoostCount() {
    const { data, error } = await supabase.rpc('my_daily_boost_count')
    if (error) {
      console.warn('Daily boost count unavailable:', error.message)
      return 0
    }
    return Number(data) || 0
  }

  async function updateArtistTipDetails({ qrUrl, number }) {
    const { data, error } = await supabase.rpc('update_artist_tip_details', {
      p_qr_url: qrUrl || '',
      p_number: number || ''
    })
    if (error) return { error: error.message }
    return { success: true, ...data }
  }

  async function requestCreatorPayout({ amountPhp, payoutMethod, accountName, accountNumber }) {
    if (!userId) return { error: 'Sign in to request a payout.' }
    const { data, error } = await supabase.rpc('request_creator_payout', {
      p_amount_php: Number(amountPhp),
      p_payout_method: payoutMethod,
      p_account_name: accountName,
      p_account_number: accountNumber
    })
    if (error) return { error: error.message }
    return { success: true, ...data }
  }

  async function collectDailyReward() {
    if (!userId || !profile) return { error: 'Not logged in' }

    const now = new Date()
    const lastReward = profile.lastRewardAt ? new Date(profile.lastRewardAt) : null

    if (lastReward && (now - lastReward) < 24 * 60 * 60 * 1000) {
      const remaining = 24 * 60 * 60 * 1000 - (now - lastReward)
      const hours = Math.floor(remaining / (1000 * 60 * 60))
      const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60))
      return { error: `Available in ${hours}h ${minutes}m` }
    }

    const rewardCoins = 5
    const newCoins = (profile.coins || 0) + rewardCoins
    const nowIso = now.toISOString()

    const { error } = await supabase
      .from('profiles')
      .update({
        coins: newCoins,
        last_reward_at: nowIso
      })
      .eq('id', userId)

    if (error) return { error: error.message }

    setProfileState(prev => ({
      ...prev,
      coins: newCoins,
      lastRewardAt: nowIso
    }))

    setMatchToast(`Daily Reward: +${rewardCoins} Coins! 🪙`)
    setTimeout(() => setMatchToast(null), 3200)

    return { success: true, reward: rewardCoins }
  }

  // ---- Referrals: invite friends, both earn 10 coins ----------------------
  const REFERRAL_REWARD = 10

  function makeReferralCode() {
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
    let code = 'MS-'
    for (let i = 0; i < 6; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)]
    }
    return code
  }

  async function getMyReferralCode() {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.referralCode) return { code: profile.referralCode }
    // Mint a unique code (retry on collision)
    for (let i = 0; i < 5; i++) {
      const code = makeReferralCode()
      const { error } = await supabase.from('profiles').update({ referral_code: code }).eq('id', userId)
      if (!error) {
        setProfileState((prev) => (prev ? { ...prev, referralCode: code } : prev))
        return { code }
      }
      // Unique violation (23505) → try another code; anything else aborts
      if (error.code !== '23505') return { error: error.message }
    }
    return { error: 'Could not mint a code — please try again.' }
  }

  async function redeemReferral(rawCode) {
    if (!userId) return { error: 'Not logged in' }
    const code = (rawCode || '').trim().toUpperCase()
    if (!code) return { error: 'Enter an invite code.' }
    if (profile?.referredBy) return { error: 'You already redeemed an invite code.' }

    const { data: referrer, error: lookupErr } = await supabase
      .from('profiles')
      .select('id, coins, name')
      .eq('referral_code', code)
      .maybeSingle()
    if (lookupErr) return { error: lookupErr.message }
    if (!referrer) return { error: 'That code does not exist. Check it and try again.' }
    if (referrer.id === userId) return { error: 'You cannot redeem your own code.' }

    const { error: linkErr } = await supabase
      .from('profiles')
      .update({ referred_by: referrer.id })
      .eq('id', userId)
    if (linkErr) return { error: linkErr.message }

    // Reward both sides
    const myCoins = (profile?.coins || 0) + REFERRAL_REWARD
    await supabase.from('profiles').update({ coins: myCoins }).eq('id', userId)
    await supabase
      .from('profiles')
      .update({ coins: (referrer.coins || 0) + REFERRAL_REWARD })
      .eq('id', referrer.id)
    await supabase.from('notifications').insert({
      user_id: referrer.id,
      title: 'Invite Reward! 🎉',
      body: `${profile?.name || 'Someone'} joined with your code. +${REFERRAL_REWARD} coins for you!`,
      type: 'referral',
      link: '/settings'
    })
    setProfileState((prev) => (prev ? { ...prev, coins: myCoins, referredBy: referrer.id } : prev))
    setMatchToast(`Invite accepted! +${REFERRAL_REWARD} Coins! 🪙`)
    setTimeout(() => setMatchToast(null), 3200)
    return { success: true, reward: REFERRAL_REWARD }
  }

  // ---- Practice streaks ----------------------------------------------------
  function practiceStreak(days) {
    const set = new Set(days || [])
    const today = new Date()
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    // Streak is alive if the last practice was today or yesterday
    let cursor = new Date(today)
    if (!set.has(key(cursor))) {
      cursor.setDate(cursor.getDate() - 1)
      if (!set.has(key(cursor))) return 0
    }
    let streak = 0
    while (set.has(key(cursor))) {
      streak++
      cursor.setDate(cursor.getDate() - 1)
    }
    return streak
  }

  function myPracticeStreak() {
    return practiceStreak(profile?.practiceDays)
  }

  async function logPractice() {
    if (!userId) return { error: 'Not logged in' }
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const days = [...(profile?.practiceDays || [])]
    if (days.includes(today)) return { streak: practiceStreak(days), already: true }
    days.push(today)
    const { error } = await supabase.from('profiles').update({ practice_days: days }).eq('id', userId)
    if (error) return { error: error.message }
    // +2 coins for today's practice
    const newCoins = (profile?.coins || 0) + 2
    await supabase.from('profiles').update({ coins: newCoins }).eq('id', userId)
    setProfileState((prev) => (prev ? { ...prev, practiceDays: days, coins: newCoins } : prev))
    return { streak: practiceStreak(days), coins: newCoins }
  }

  // ---- Vocal lessons & practice -------------------------------------------
  async function saveVocalProfile(range) {
    if (!range) return { error: 'No vocal range provided.' }
    const payload = {
      lowMidi: Math.round(Number(range.lowMidi)),
      highMidi: Math.round(Number(range.highMidi)),
      lowLabel: range.lowLabel || '',
      highLabel: range.highLabel || '',
      voiceType: range.voiceType || 'Unclassified',
      confidence: range.confidence || null,
      updatedAt: new Date().toISOString()
    }
    writeLocalVocalProfile(payload)

    if (!userId || !isSupabaseConfigured) {
      return { saved: false, local: true, range: payload }
    }

    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          vocal_range_low: payload.lowMidi,
          vocal_range_high: payload.highMidi,
          voice_type: payload.voiceType
        })
        .eq('id', userId)
      if (error) {
        console.error('Failed to save vocal range', error)
        return { saved: false, local: true, error: error.message, range: payload }
      }
      setProfileState((prev) =>
        prev
          ? {
              ...prev,
              vocalRangeLow: payload.lowMidi,
              vocalRangeHigh: payload.highMidi,
              voiceType: payload.voiceType
            }
          : prev
      )
      return { saved: true, range: payload }
    } catch (err) {
      console.error('Failed to save vocal range', err)
      return { saved: false, local: true, error: err.message, range: payload }
    }
  }

  async function fetchVocalLessons() {
    if (!isSupabaseConfigured) return []
    try {
      const { data, error } = await supabase
        .from('vocal_lessons')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
      if (error) {
        console.error('Failed to load vocal lessons', error)
        return []
      }
      return (data || []).map(mapDbLesson).filter(Boolean)
    } catch (err) {
      console.error('Failed to load vocal lessons', err)
      return []
    }
  }

  async function fetchVocalPracticeLogs() {
    const localLogs = readLocalPracticeLogs()
    if (!userId || !isSupabaseConfigured) return localLogs
    try {
      const { data, error } = await supabase
        .from('vocal_practice_logs')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(300)
      if (error) {
        console.error('Failed to load vocal practice logs', error)
        return localLogs
      }
      return mergeVocalLogs((data || []).map(normalizeLog), localLogs)
    } catch (err) {
      console.error('Failed to load vocal practice logs', err)
      return localLogs
    }
  }

  async function logVocalPractice({
    lessonId,
    lessonSlug,
    lessonTitle,
    category,
    accuracy,
    durationSeconds,
    notesHit,
    notesTotal
  }) {
    const now = new Date()
    const localLog = appendLocalPracticeLog({
      id: `local-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
      lessonId: lessonId || null,
      lessonSlug: lessonSlug || '',
      lessonTitle: lessonTitle || 'Vocal lesson',
      category: category || 'Daily Warm-Ups',
      accuracy: Math.round(Number(accuracy) || 0),
      durationSeconds: Math.round(Number(durationSeconds) || 0),
      notesHit: Number(notesHit) || 0,
      notesTotal: Number(notesTotal) || 0,
      createdAt: now.toISOString(),
      local: true
    })

    let saved = false
    let remoteLog = null

    if (userId && isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('vocal_practice_logs')
          .insert({
            user_id: userId,
            lesson_id: isUuid(lessonId) ? lessonId : null,
            lesson_slug: lessonSlug || null,
            lesson_title: lessonTitle || 'Vocal lesson',
            category: category || 'Daily Warm-Ups',
            accuracy: localLog.accuracy,
            duration_seconds: localLog.durationSeconds,
            notes_hit: localLog.notesHit,
            notes_total: localLog.notesTotal
          })
          .select()
          .single()
        if (error) {
          console.error('Failed to save vocal practice log', error)
        } else if (data) {
          saved = true
          remoteLog = normalizeLog(data)
          removeLocalPracticeLog(localLog.id)
        }
      } catch (err) {
        console.error('Failed to save vocal practice log', err)
      }
    }

    const allLogs = mergeVocalLogs(remoteLog ? [remoteLog] : [], readLocalPracticeLogs())
    const range = readLocalVocalProfile()
    const stats = computeVocalStats(allLogs, {
      hasRange: Boolean(range?.lowMidi && range?.highMidi)
    })
    const streak = stats.currentStreak
    const badgeIds = stats.badges.map((badge) => badge.id)
    const previousBadges = profile?.vocalBadges || []
    const newBadges = stats.badges.filter((badge) => !previousBadges.includes(badge.id))

    if (userId && isSupabaseConfigured) {
      try {
        const { error } = await supabase
          .from('profiles')
          .update({
            vocal_streak: streak,
            last_vocal_practice: localDateKey(now),
            vocal_badges: badgeIds
          })
          .eq('id', userId)
        if (error) {
          console.error('Failed to update vocal streak', error)
        } else {
          setProfileState((prev) =>
            prev
              ? {
                  ...prev,
                  vocalStreak: streak,
                  lastVocalPractice: localDateKey(now),
                  vocalBadges: badgeIds
                }
              : prev
          )
        }
      } catch (err) {
        console.error('Failed to update vocal streak', err)
      }
    }

    return {
      saved,
      local: !saved,
      log: remoteLog || localLog,
      stats,
      streak,
      newBadges
    }
  }

  // ---- Gig reviews ---------------------------------------------------------
  async function leaveGigReview({ gigId, revieweeId, rating, comment }) {
    if (!userId) return { error: 'Not logged in' }
    if (!gigId || !revieweeId) return { error: 'Missing gig or musician.' }
    if (revieweeId === userId) return { error: 'You cannot review yourself.' }
    const r = Math.round(Number(rating))
    if (!(r >= 1 && r <= 5)) return { error: 'Pick a rating from 1 to 5 stars.' }
    const { error } = await supabase.from('gig_reviews').insert({
      gig_id: gigId,
      reviewer_id: userId,
      reviewee_id: revieweeId,
      rating: r,
      comment: (comment || '').trim()
    })
    if (error) {
      if (error.code === '23505') return { error: 'You already reviewed this musician for this gig.' }
      return { error: error.message }
    }
    return { success: true }
  }

  async function fetchGigReviews(gigId) {
    if (!gigId) return []
    const { data, error } = await supabase
      .from('gig_reviews')
      .select('*, reviewer:reviewer_id(name, avatar_url, swatch), reviewee:reviewee_id(name)')
      .eq('gig_id', gigId)
      .order('created_at', { ascending: false })
    if (error) {
      console.error('Failed to load gig reviews', error)
      return []
    }
    return data || []
  }

  async function fetchMyGigReview(gigId) {
    if (!userId || !gigId) return []
    const { data } = await supabase
      .from('gig_reviews')
      .select('reviewee_id')
      .eq('gig_id', gigId)
      .eq('reviewer_id', userId)
    return (data || []).map((r) => r.reviewee_id)
  }

  async function fetchUserReviews(targetUserId) {
    if (!targetUserId) return { avg: 0, count: 0, reviews: [] }
    const { data, error } = await supabase
      .from('gig_reviews')
      .select('*, reviewer:reviewer_id(name, avatar_url, swatch)')
      .eq('reviewee_id', targetUserId)
      .order('created_at', { ascending: false })
      .limit(20)
    if (error) {
      console.error('Failed to load user reviews', error)
      return { avg: 0, count: 0, reviews: [] }
    }
    const reviews = data || []
    const avg = reviews.length
      ? reviews.reduce((a, r) => a + (r.rating || 0), 0) / reviews.length
      : 0
    return { avg, count: reviews.length, reviews }
  }

  // ---- Tips: send coins to another musician --------------------------------
  async function tipUser(targetUserId, amount, sampleId) {
    const amt = Math.floor(Number(amount))
    if (!userId) return { error: 'Not logged in' }
    if (!targetUserId || targetUserId === userId) return { error: 'You cannot tip yourself.' }
    if (!(amt >= 1)) return { error: 'Tip at least 1 coin.' }
    if ((profile?.coins || 0) < amt) return { error: `Not enough coins (you have ${profile?.coins || 0}).` }

    const myCoins = (profile?.coins || 0) - amt
    const { error: spendErr } = await supabase.from('profiles').update({ coins: myCoins }).eq('id', userId)
    if (spendErr) return { error: spendErr.message }
    const { data: target } = await supabase.from('profiles').select('coins').eq('id', targetUserId).single()
    if (target) {
      await supabase.from('profiles').update({ coins: (target.coins || 0) + amt }).eq('id', targetUserId)
    }
    await supabase.from('notifications').insert({
      user_id: targetUserId,
      title: `💰 You got a ${amt}-coin tip!`,
      body: `${profile?.name || 'Someone'} tipped you${sampleId ? ' on your post' : ''}.`,
      type: 'tip',
      link: sampleId ? '/feed' : `/profile/${userId}`
    })
    setProfileState((prev) => (prev ? { ...prev, coins: myCoins } : prev))
    return { success: true }
  }

  // ---- Stories (24h) ---------------------------------------------------------
  async function fetchActiveStories() {
    const { data, error } = await supabase
      .from('stories')
      .select('*, profiles(name, avatar_url, swatch)')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) {
      console.error('Failed to load stories', error)
      return []
    }
    // Group by author, newest first
    const byUser = {}
    for (const s of data || []) {
      const author = normalizeProfile(s.profiles)
      if (!byUser[s.user_id]) {
        byUser[s.user_id] = { userId: s.user_id, author, items: [] }
      }
      byUser[s.user_id].items.push(s)
    }
    return Object.values(byUser).sort((a, b) => {
      const mineA = a.userId === userId ? 0 : 1
      const mineB = b.userId === userId ? 0 : 1
      if (mineA !== mineB) return mineA - mineB
      return new Date(b.items[0].created_at) - new Date(a.items[0].created_at)
    })
  }

  async function postStory({ file, caption }) {
    if (!userId) return { error: 'Not logged in' }
    if (!file) return { error: 'Choose a photo or short video.' }
    const isVideo = (file.type || '').startsWith('video/')
    const ext = (file.name.split('.').pop() || (isVideo ? 'mp4' : 'jpg')).toLowerCase()
    const path = `${userId}/story_${Date.now()}.${ext}`
    const { error: uploadError } = await supabase.storage.from('samples').upload(path, file)
    if (uploadError) return { error: uploadError.message }
    const { data: urlData } = supabase.storage.from('samples').getPublicUrl(path)
    const { error: dbErr } = await supabase.from('stories').insert({
      user_id: userId,
      url: urlData.publicUrl,
      type: isVideo ? 'video' : 'image',
      caption: (caption || '').trim()
    })
    if (dbErr) return { error: dbErr.message }
    return { success: true }
  }

  async function deleteStory(storyId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase.from('stories').delete().eq('id', storyId).eq('user_id', userId)
    if (error) return { error: error.message }
    return { success: true }
  }

  // ---- Gig boosts (15 coins → top of board for 7 days) ----------------------
  const BOOST_COST = 15

  async function boostGig(gigId) {
    if (!userId) return { error: 'Not logged in' }
    if ((profile?.coins || 0) < BOOST_COST) {
      return { error: `Not enough coins (boost costs ${BOOST_COST}).` }
    }
    const { data: gig, error: fetchErr } = await supabase
      .from('gigs')
      .select('posted_by')
      .eq('id', gigId)
      .single()
    if (fetchErr || !gig) return { error: 'Gig not found.' }
    if (gig.posted_by !== userId) return { error: 'Only the poster can boost this gig.' }

    const newCoins = (profile?.coins || 0) - BOOST_COST
    const { error: coinErr } = await supabase.from('profiles').update({ coins: newCoins }).eq('id', userId)
    if (coinErr) return { error: coinErr.message }
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    const { error: boostErr } = await supabase.from('gigs').update({ boost_expires_at: expires }).eq('id', gigId)
    if (boostErr) return { error: boostErr.message }
    setProfileState((prev) => (prev ? { ...prev, coins: newCoins } : prev))
    await fetchGigs()
    return { success: true, expires }
  }

  // ---- Gig RSVPs ("I'm going") --------------------------------------------------
  async function fetchRsvps(gigId) {
    if (!gigId) return { count: 0, mine: false, list: [] }
    const { data, error } = await supabase
      .from('gig_rsvps')
      .select('*, profiles:user_id(name, avatar_url, swatch)')
      .eq('gig_id', gigId)
      .order('created_at', { ascending: true })
    if (error) {
      console.error('Failed to load RSVPs', error)
      return { count: 0, mine: false, list: [] }
    }
    const list = data || []
    return {
      count: list.length,
      mine: userId ? list.some((r) => r.user_id === userId) : false,
      list: list.map((r) => ({ ...r, profile: normalizeProfile(r.profiles) }))
    }
  }

  async function rsvpGig(gigId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase.from('gig_rsvps').insert({ gig_id: gigId, user_id: userId })
    if (error) {
      if (error.code === '23505') return { error: 'You already RSVPd.' }
      return { error: error.message }
    }
    return { success: true }
  }

  async function unrsvpGig(gigId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase.from('gig_rsvps').delete().eq('gig_id', gigId).eq('user_id', userId)
    if (error) return { error: error.message }
    return { success: true }
  }

  // ---- Band setlists ---------------------------------------------------------------
  async function fetchSetlist(bandId) {
    if (!bandId) return []
    const { data, error } = await supabase
      .from('band_setlists')
      .select('*')
      .eq('band_id', bandId)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true })
    if (error) {
      console.error('Failed to load setlist', error)
      return []
    }
    return data || []
  }

  async function addSetlistSong(bandId, { title, artist, songKey, notes }) {
    if (!userId) return { error: 'Not logged in' }
    if (!title?.trim()) return { error: 'Song title is required.' }
    const { data: existing } = await supabase
      .from('band_setlists')
      .select('position')
      .eq('band_id', bandId)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle()
    const { error } = await supabase.from('band_setlists').insert({
      band_id: bandId,
      title: title.trim(),
      artist: (artist || '').trim(),
      song_key: (songKey || '').trim(),
      notes: (notes || '').trim(),
      position: (existing?.position ?? -1) + 1,
      created_by: userId
    })
    if (error) return { error: error.message }
    return { success: true }
  }

  async function deleteSetlistSong(songId) {
    const { error } = await supabase.from('band_setlists').delete().eq('id', songId)
    if (error) return { error: error.message }
    return { success: true }
  }

  // ---- Band availability (free/busy days) ----------------------------------------------
  async function fetchBandAvailability(bandId) {
    if (!bandId) return {}
    const { data, error } = await supabase
      .from('band_availability')
      .select('*')
      .eq('band_id', bandId)
    if (error) {
      console.error('Failed to load availability', error)
      return {}
    }
    // { [userId]: { [day]: 'free' | 'busy' } }
    const map = {}
    for (const row of data || []) {
      if (!map[row.user_id]) map[row.user_id] = {}
      map[row.user_id][row.day] = row.status
    }
    return map
  }

  async function setAvailability(bandId, day, status) {
    if (!userId) return { error: 'Not logged in' }
    if (status !== 'free' && status !== 'busy') return { error: 'Invalid status.' }
    const { error } = await supabase.from('band_availability').upsert(
      { band_id: bandId, user_id: userId, day, status },
      { onConflict: 'band_id,user_id,day' }
    )
    if (error) return { error: error.message }
    return { success: true }
  }

  async function unmatch(matchId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase.from('matches').delete().eq('id', matchId)
    if (error) return { error: error.message }
    setMatches(prev => prev.filter(m => m.id !== matchId))
    return { success: true }
  }

  async function blockUser(targetUserId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase.from('blocks').insert({ blocker_id: userId, blocked_id: targetUserId })
    if (error) return { error: error.message }

    // Also unmatch if a match exists
    const match = matches.find(m => m.otherProfile.id === targetUserId)
    if (match) {
      await unmatch(match.id)
    }

    // Refresh musicians to remove the blocked user
    refreshMusicians()
    return { success: true }
  }

  async function sendAdminInvite(targetUserId, message) {
    if (!userId || profile?.role !== 'admin') return { error: 'Not authorized' }

    const { data: invite, error: inviteErr } = await supabase
      .from('admin_invitations')
      .insert({
        admin_id: userId,
        user_id: targetUserId,
        message,
        status: 'pending'
      })
      .select()
      .single()

    if (inviteErr) return { error: inviteErr.message }

    // Also send a notification
    await supabase.from('notifications').insert({
      user_id: targetUserId,
      title: 'Special Invitation ✉️',
      body: message.slice(0, 100) + (message.length > 100 ? '...' : ''),
      type: 'admin_invite',
      link: '/invitations'
    })

    return { success: true }
  }

  async function respondToInvite(inviteId, status) {
    if (!userId) return { error: 'Not logged in' }

    const { error } = await supabase
      .from('admin_invitations')
      .update({ status })
      .eq('id', inviteId)
      .eq('user_id', userId)

    if (error) return { error: error.message }

    // Notify admin
    const { data: invite } = await supabase.from('admin_invitations').select('admin_id').eq('id', inviteId).single()
    if (invite) {
      await supabase.from('notifications').insert({
        user_id: invite.admin_id,
        title: `Invite ${status}!`,
        body: `${profile.name} has ${status} your invitation.`,
        type: 'invite_response'
      })
    }

    return { success: true }
  }

  async function fetchMyInvitations() {
    if (!userId) return []
    const { data, error } = await supabase
      .from('admin_invitations')
      .select('*, profiles:admin_id(name, avatar_url, swatch)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Fetch invites error', error)
      return []
    }
    return data
  }

  async function createPost(postData) {
    if (!userId) return { error: 'Not logged in' }

    const { data, error } = await supabase
      .from('samples')
      .insert({
        user_id: userId,
        ...postData
      })
      .select()
      .single()

    if (error) return { error: error.message }

    // Award 10 points for posting
    const newPoints = (profile.points || 0) + 10
    await supabase.from('profiles').update({ recommend_points: newPoints }).eq('id', userId)
    setProfileState(prev => ({ ...prev, points: newPoints }))

    return { success: true, post: data }
  }

  async function fetchCommunityMessages() {
    const { data, error } = await supabase
      .from('community_messages')
      .select(`
        *,
        profiles(name, avatar_url, swatch, role),
        reply_to_msg:reply_to(*, profiles:profiles(name, avatar_url, swatch))
      `)
      .order('created_at', { ascending: true })
      .limit(200)

    if (error) {
      console.error('Fetch community messages error', error)
      return []
    }
    return (data || []).map(m => ({
      ...m,
      author: normalizeProfile(m.profiles),
      replyTo: m.reply_to_msg ? {
        id: m.reply_to_msg.id,
        text: m.reply_to_msg.text,
        author: normalizeProfile(m.reply_to_msg.profiles)
      } : null,
      mentions: m.mentions || []
    }))
  }

  async function sendCommunityMessage({ text, replyTo, mentions }) {
    if (!userId) return { error: 'Not logged in' }
    const mentionIds = (mentions || []).map((m) => m.id || m)
    const { data, error } = await supabase
      .from('community_messages')
      .insert({
        sender_id: userId,
        text,
        reply_to: replyTo || null,
        mentions: mentionIds
      })
      .select(`
        *,
        profiles(name, avatar_url, swatch, role),
        reply_to_msg:reply_to(*, profiles:profiles(name, avatar_url, swatch))
      `)
      .single()

    if (error) return { error: error.message }

    const message = {
      ...data,
      author: normalizeProfile(data.profiles),
      replyTo: data.reply_to_msg ? {
        id: data.reply_to_msg.id,
        text: data.reply_to_msg.text,
        author: normalizeProfile(data.reply_to_msg.profiles)
      } : null,
      mentions: data.mentions || []
    }

    // Notify mentioned users
    if (mentionIds.length) {
      const notifs = mentionIds.map((uid) => ({
        user_id: uid,
        title: `@${profile?.name || 'Someone'} mentioned you`,
        body: `"${text.slice(0, 60)}${text.length > 60 ? '…' : ''}" in Community Chat`,
        type: 'mention',
        link: '/community/chat'
      }))
      await supabase.from('notifications').insert(notifs)
    }

    return { success: true, message }
  }

  async function fetchCommunityReactions(messageIds) {
    if (!userId || !messageIds?.length) return {}
    const { data, error } = await supabase
      .from('community_message_reactions')
      .select('message_id, user_id, emoji')
      .in('message_id', messageIds)
    if (error) {
      console.error('Failed to load community reactions', error)
      return {}
    }
    const map = {}
    ;(data || []).forEach((r) => {
      if (!map[r.message_id]) map[r.message_id] = []
      map[r.message_id].push(r)
    })
    return map
  }

  async function toggleCommunityReaction(messageId, emoji, hasReacted) {
    if (!userId) return
    if (hasReacted) {
      const { error } = await supabase
        .from('community_message_reactions')
        .delete()
        .eq('message_id', messageId)
        .eq('user_id', userId)
        .eq('emoji', emoji)
      if (error) console.error('Failed to remove community reaction', error)
    } else {
      const { error } = await supabase
        .from('community_message_reactions')
        .upsert({ message_id: messageId, user_id: userId, emoji }, { onConflict: 'message_id,user_id,emoji', ignoreDuplicates: true })
      if (error) console.error('Failed to add community reaction', error)
    }
  }

  // ---- Direct Messages (1-on-1) ---------------------------------------------
  async function fetchDirectConversations() {
    if (!userId) return []
    const { data, error } = await supabase
      .from('direct_messages')
      .select('*, sender:profiles(name, avatar_url, swatch), recipient:profiles(name, avatar_url, swatch)')
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
      .order('created_at', { ascending: false })
    if (error) {
      console.error('Fetch direct conversations error', error)
      return []
    }
    // Collapse to latest message per partner
    const byPartner = {}
    ;(data || []).forEach((m) => {
      const partnerId = m.sender_id === userId ? m.recipient_id : m.sender_id
      const partner = m.sender_id === userId ? m.recipient : m.sender
      if (!byPartner[partnerId] || new Date(m.created_at) > new Date(byPartner[partnerId].created_at)) {
        byPartner[partnerId] = { ...m, partner }
      }
    })
    return Object.values(byPartner).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }

  async function fetchDirectMessages(otherUserId, limit = 100) {
    if (!userId || !otherUserId) return []
    const { data, error } = await supabase
      .from('direct_messages')
      .select('*, profiles(name, avatar_url, swatch)')
      .or(`and(sender_id.eq.${userId},recipient_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},recipient_id.eq.${userId})`)
      .order('created_at', { ascending: true })
      .limit(limit)
    if (error) {
      console.error('Fetch direct messages error', error)
      return []
    }
    return (data || []).map(m => ({
      ...m,
      author: normalizeProfile(m.profiles),
      isMe: m.sender_id === userId
    }))
  }

  async function sendDirectMessage(recipientId, text) {
    if (!userId) return { error: 'Not logged in' }
    if (recipientId === userId) return { error: 'Cannot message yourself' }
    const { data, error } = await supabase
      .from('direct_messages')
      .insert({ sender_id: userId, recipient_id: recipientId, text })
      .select('*, profiles(name, avatar_url, swatch)')
      .single()
    if (error) return { error: error.message }
    // Notify recipient
    await supabase.from('notifications').insert({
      user_id: recipientId,
      title: `💬 New message from ${profile?.name || 'Someone'}`,
      body: `"${text.slice(0, 60)}${text.length > 60 ? '…' : ''}"`,
      type: 'dm',
      link: `/dm/${userId}`
    })
    return { success: true, message: { ...data, author: normalizeProfile(data.profiles), isMe: true } }
  }

  async function markDirectMessagesRead(otherUserId) {
    if (!userId || !otherUserId) return
    await supabase
      .from('direct_messages')
      .update({ read: true })
      .eq('sender_id', otherUserId)
      .eq('recipient_id', userId)
      .eq('read', false)
  }

  async function sendHireRequest(targetUserId, message = '') {
    if (!userId || !profile) return { error: 'Not logged in' }
    if (targetUserId === userId) return { error: 'Cannot hire yourself' }

    const { error } = await supabase.from('notifications').insert({
      user_id: targetUserId,
      title: '💼 Hire Request!',
      body: `${profile.name} wants to hire you! ${message ? '"' + message + '"' : ''}`,
      type: 'application',
      link: `/profile/${userId}`
    })

    if (error) {
      console.error('Failed to send hire notification:', error)
      if (error.message?.includes('row-level security')) {
        return { error: 'Supabase RLS policy missing on notifications table. Please run the SQL fix script in your Supabase SQL Editor.' }
      }
      return { error: error.message }
    }
    return { success: true }
  }

  async function sendCollabRequest(targetUserId, message = '') {
    if (!userId || !profile) return { error: 'Not logged in' }
    if (targetUserId === userId) return { error: 'Cannot collab with yourself' }

    const { error } = await supabase.from('notifications').insert({
      user_id: targetUserId,
      title: '🤝 Collaboration Request!',
      body: `${profile.name} wants to collaborate on music with you! ${message ? '"' + message + '"' : ''}`,
      type: 'follow',
      link: `/profile/${userId}`
    })

    if (error) {
      console.error('Failed to send collab notification:', error)
      if (error.message?.includes('row-level security')) {
        return { error: 'Supabase RLS policy missing on notifications table. Please run the SQL fix script in your Supabase SQL Editor.' }
      }
      return { error: error.message }
    }
    return { success: true }
  }

  async function sendDuetInvite(targetUserId, sampleId) {
    if (!userId || !profile) return { error: 'Not logged in' }
    if (targetUserId === userId) return { error: 'Cannot invite yourself' }

    const { data: sample } = await supabase.from('samples').select('name').eq('id', sampleId).single()
    const trackName = sample?.name || 'a track'

    const { error } = await supabase.from('notifications').insert({
      user_id: targetUserId,
      title: '🎤 Duet Invite!',
      body: `${profile.name} invited you to duet on "${trackName}". Tap to open it in Duet Studio.`,
      type: 'duet_invite',
      link: `/duet?base=${sampleId}&from=${userId}`
    })

    if (error) return { error: error.message }
    return { success: true }
  }

  async function notifyDuetComplete(inviterId, trackName) {
    if (!userId || !profile || inviterId === userId) return
    const { error } = await supabase.from('notifications').insert({
      user_id: inviterId,
      title: '🎶 Duet Complete!',
      body: `${profile.name} finished your duet on "${trackName}". Check the feed!`,
      type: 'duet_invite',
      link: '/feed'
    })
    if (error) console.error('Failed to notify duet complete', error)
  }

  async function respondToRequest(notification, accepted) {
    if (!userId || !profile) return { error: 'Not logged in' }

    let senderId = null
    if (notification.link && notification.link.includes('/profile/')) {
      senderId = notification.link.replace('/profile/', '').trim()
    }

    if (senderId && senderId !== userId) {
      const isCollab = notification.title?.includes('Collab') || notification.title?.includes('Collaboration')
      const reqType = isCollab ? 'collaboration request' : 'request'

      const { error: notifyErr } = await supabase.from('notifications').insert({
        user_id: senderId,
        title: accepted ? `Request Accepted! 🎉` : `Request Update`,
        body: accepted
          ? `${profile.name} accepted your ${reqType}! Say hi and start making music.`
          : `${profile.name} declined your ${reqType}.`,
        type: 'invite_response',
        link: `/profile/${userId}`
      })
      if (notifyErr) console.error(notifyErr)
    }

    await markNotificationRead(notification.id)
    return { success: true, senderId }
  }

  // ---- Bands -------------------------------------------------------------
  async function fetchBands() {
    const { data, error } = await supabase
      .from('bands')
      .select('*, profiles:created_by(name, avatar_url), band_members(user_id, role, status)')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Fetch bands error:', error)
      return []
    }

    return (data || []).map(b => ({
      ...b,
      creator: normalizeProfile(b.profiles),
      activeMembers: (b.band_members || []).filter(m => m.status === 'active'),
      pendingMembers: (b.band_members || []).filter(m => m.status === 'pending')
    }))
  }

  async function fetchBandById(bandId) {
    const { data, error } = await supabase
      .from('bands')
      .select('*, profiles:created_by(name, avatar_url), band_members(*, profiles:user_id(*))')
      .eq('id', bandId)
      .maybeSingle()

    if (error || !data) {
      console.error('Fetch band by id error:', error)
      return null
    }

    const members = (data.band_members || []).map(m => ({
      ...m,
      profile: normalizeProfile(m.profiles)
    }))

    return {
      ...data,
      creator: normalizeProfile(data.profiles),
      members
    }
  }

  async function createBand({ name, bio, genre, location, status, imageFile }) {
    if (!userId || !profile) return { error: 'Not logged in' }
    if (!name.trim()) return { error: 'Band name is required' }

    let imageUrl = null
    if (imageFile) {
      const ext = imageFile.name.split('.').pop()
      const path = `${userId}/band_${Date.now()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('samples').upload(path, imageFile)
      if (!uploadError) {
        const { data: urlData } = supabase.storage.from('samples').getPublicUrl(path)
        imageUrl = urlData.publicUrl
      }
    }

    const { data: band, error: bandErr } = await supabase
      .from('bands')
      .insert({
        created_by: userId,
        name: name.trim(),
        bio: bio?.trim() || '',
        genre: genre || 'Rock',
        location: location?.trim() || profile.location || 'Local',
        status: status || 'Looking for Members',
        image_url: imageUrl
      })
      .select()
      .single()

    if (bandErr) {
      console.error('Create band error:', bandErr)
      if (bandErr.message?.includes('schema cache') || bandErr.message?.includes('does not exist')) {
        return { error: 'The "bands" table is missing in Supabase. Please run the SQL snippet in your Supabase SQL Editor.' }
      }
      return { error: bandErr.message }
    }

    // Add creator as Founder/Leader active member
    await supabase.from('band_members').insert({
      band_id: band.id,
      user_id: userId,
      role: 'Founder / Leader',
      status: 'active'
    })

    return { success: true, band }
  }

  async function inviteBandMember(bandId, targetUserId, role) {
    if (!userId || !profile) return { error: 'Not logged in' }
    if (!role.trim()) return { error: 'Role is required' }

    const { data: band } = await supabase.from('bands').select('name').eq('id', bandId).single()
    const bandName = band?.name || 'a band'

    const { error: memErr } = await supabase.from('band_members').upsert({
      band_id: bandId,
      user_id: targetUserId,
      role: role.trim(),
      status: 'pending'
    }, { onConflict: 'band_id,user_id' })

    if (memErr) return { error: memErr.message }

    const { error: notifyErr } = await supabase.from('notifications').insert({
      user_id: targetUserId,
      title: `Band Invitation! 🎸`,
      body: `${profile.name} invited you to join "${bandName}" as ${role.trim()}.`,
      type: 'admin_invite',
      link: `/bands/${bandId}`
    })
    if (notifyErr) console.error(notifyErr)

    return { success: true }
  }

  async function respondToBandInvite(bandId, accept) {
    if (!userId || !profile) return { error: 'Not logged in' }

    if (accept) {
      const { error } = await supabase
        .from('band_members')
        .update({ status: 'active' })
        .eq('band_id', bandId)
        .eq('user_id', userId)

      if (error) return { error: error.message }
      return { success: true }
    } else {
      const { error } = await supabase
        .from('band_members')
        .delete()
        .eq('band_id', bandId)
        .eq('user_id', userId)

      if (error) return { error: error.message }
      return { success: true }
    }
  }

  async function removeBandMember(bandId, targetUserId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase
      .from('band_members')
      .delete()
      .eq('band_id', bandId)
      .eq('user_id', targetUserId)

    if (error) return { error: error.message }
    return { success: true }
  }

  async function updateBandMemberRole(bandId, targetUserId, newRole) {
    if (!userId) return { error: 'Not logged in' }
    if (!newRole.trim()) return { error: 'Role is required' }
    const { error } = await supabase
      .from('band_members')
      .update({ role: newRole.trim() })
      .eq('band_id', bandId)
      .eq('user_id', targetUserId)

    if (error) return { error: error.message }
    return { success: true }
  }

  async function updateBand(bandId, fields, imageFile) {
    if (!userId) return { error: 'Not logged in' }
    if (!fields.name?.trim()) return { error: 'Band name is required' }

    let imageUrl
    if (imageFile) {
      const ext = imageFile.name.split('.').pop()
      const path = `${userId}/band_${bandId}_${Date.now()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('samples').upload(path, imageFile)
      if (uploadError) return { error: uploadError.message }
      const { data: urlData } = supabase.storage.from('samples').getPublicUrl(path)
      imageUrl = urlData.publicUrl
    }

    const payload = {
      name: fields.name.trim(),
      bio: fields.bio?.trim() || '',
      genre: fields.genre || 'Rock',
      location: fields.location?.trim() || 'Local',
      status: fields.status || 'Looking for Members'
    }
    if (imageUrl) payload.image_url = imageUrl

    const { error } = await supabase
      .from('bands')
      .update(payload)
      .eq('id', bandId)
      .eq('created_by', userId)

    if (error) return { error: error.message }
    return { success: true }
  }

  async function updateBandStatus(bandId, newStatus) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase
      .from('bands')
      .update({ status: newStatus })
      .eq('id', bandId)
      .eq('created_by', userId)

    if (error) return { error: error.message }
    return { success: true }
  }

  async function updateAccountType(newType) {
    if (!userId) return { error: 'Not logged in' }
    if (!newType?.trim()) return { error: 'Account type is required' }
    const { data, error } = await supabase
      .from('profiles')
      .update({ account_type: newType.trim() })
      .eq('id', userId)
      .select()
      .single()

    if (error) return { error: error.message }
    setProfileState(normalizeProfile(data))
    return { success: true }
  }

  // ---- Missing Sound TV --------------------------------------------------
  async function fetchTvSlots() {
    const { data, error } = await supabase
      .from('tv_slots')
      .select('*, profiles:user_id(name, avatar_url, swatch)')
      .order('is_live', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      console.error('Fetch TV slots error', error)
      return []
    }
    return (data || []).map((s) => ({
      ...s,
      streamer: s.profiles ? { name: s.profiles.name, avatarUrl: s.profiles.avatar_url, swatch: s.profiles.swatch } : null
    }))
  }

  async function createTvSlot({ title, description, platform, streamUrl, scheduledAt, isLive }) {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.role !== 'admin') return { error: 'Only admins can go live' }
    if (!title.trim()) return { error: 'Title is required' }
    if (!streamUrl.trim()) return { error: 'Stream URL is required' }
    const { data, error } = await supabase
      .from('tv_slots')
      .insert({
        user_id: userId,
        title: title.trim(),
        description: description?.trim() || '',
        platform,
        stream_url: streamUrl.trim(),
        scheduled_at: scheduledAt || null,
        is_live: !!isLive
      })
      .select()
      .single()

    if (error) return { error: error.message }
    return { success: true, slot: data }
  }

  async function setTvSlotLive(slotId, isLive) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase
      .from('tv_slots')
      .update({ is_live: isLive })
      .eq('id', slotId)
      .eq('user_id', userId)

    if (error) return { error: error.message }
    return { success: true }
  }

  async function deleteTvSlot(slotId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase
      .from('tv_slots')
      .delete()
      .eq('id', slotId)
      .eq('user_id', userId)

    if (error) return { error: error.message }
    return { success: true }
  }

  // ---- Events + nomination awards ----------------------------------------
  function normalizeEvent(row) {
    return {
      id: row.id,
      title: row.title,
      description: row.description || '',
      eventDate: row.event_date,
      endDate: row.end_date || null,
      venue: row.venue || '',
      location: row.location || '',
      imageUrl: row.image_url || null,
      ticketUrl: row.ticket_url || null,
      isPublished: row.is_published !== false,
      createdBy: row.created_by,
      createdAt: row.created_at
    }
  }

  async function fetchEvents() {
    setEventsLoading(true)
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('event_date', { ascending: true })

    if (error) {
      console.error('Failed to load events', error)
      setEventsLoading(false)
      return
    }
    setEvents((data || []).map(normalizeEvent))
    setEventsLoading(false)
  }

  async function createEvent(fields) {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.role !== 'admin') return { error: 'Only admins can add events' }
    if (!fields.title?.trim()) return { error: 'Event title is required' }
    if (!fields.eventDate) return { error: 'Pick a date and time' }

    const { error } = await supabase.from('events').insert({
      title: fields.title.trim(),
      description: fields.description?.trim() || '',
      event_date: new Date(fields.eventDate).toISOString(),
      end_date: fields.endDate ? new Date(fields.endDate).toISOString() : null,
      venue: fields.venue?.trim() || '',
      location: fields.location?.trim() || '',
      image_url: fields.imageUrl?.trim() || null,
      ticket_url: fields.ticketUrl?.trim() || null,
      is_published: fields.isPublished !== false,
      created_by: userId
    })

    if (error) return { error: error.message }
    await fetchEvents()
    return { success: true }
  }

  async function updateEvent(eventId, fields) {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.role !== 'admin') return { error: 'Only admins can edit events' }
    if (!fields.title?.trim()) return { error: 'Event title is required' }
    if (!fields.eventDate) return { error: 'Pick a date and time' }

    const { error } = await supabase
      .from('events')
      .update({
        title: fields.title.trim(),
        description: fields.description?.trim() || '',
        event_date: new Date(fields.eventDate).toISOString(),
        end_date: fields.endDate ? new Date(fields.endDate).toISOString() : null,
        venue: fields.venue?.trim() || '',
        location: fields.location?.trim() || '',
        image_url: fields.imageUrl?.trim() || null,
        ticket_url: fields.ticketUrl?.trim() || null,
        is_published: fields.isPublished !== false,
        updated_at: new Date().toISOString()
      })
      .eq('id', eventId)

    if (error) return { error: error.message }
    await fetchEvents()
    return { success: true }
  }

  async function deleteEvent(eventId) {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.role !== 'admin') return { error: 'Only admins can delete events' }
    const { error } = await supabase.from('events').delete().eq('id', eventId)
    if (error) return { error: error.message }
    await fetchEvents()
    return { success: true }
  }

  function normalizeNomination(row) {
    return {
      id: row.id,
      categoryId: row.category_id,
      nomineeName: row.nominee_name,
      nomineeType: row.nominee_type || 'Artist',
      reason: row.reason || '',
      link: row.link || null,
      status: row.status || 'pending',
      nominatedBy: row.nominated_by,
      nominator: row.nominator
        ? { name: row.nominator.name, avatarUrl: row.nominator.avatar_url, swatch: row.nominator.swatch }
        : null,
      createdAt: row.created_at
    }
  }

  async function fetchAwards() {
    setAwardsLoading(true)
    const [{ data: cats, error: catErr }, { data: noms, error: nomErr }] = await Promise.all([
      supabase.from('award_categories').select('*').order('deadline', { ascending: true }),
      supabase
        .from('award_nominations')
        .select('*, nominator:profiles(name, avatar_url, swatch)')
        .order('created_at', { ascending: false })
    ])

    if (catErr) console.error('Failed to load award categories', catErr)
    if (nomErr) console.error('Failed to load award nominations', nomErr)

    const nominations = (noms || []).map(normalizeNomination)
    const byCategory = {}
    nominations.forEach((n) => {
      if (!byCategory[n.categoryId]) byCategory[n.categoryId] = []
      byCategory[n.categoryId].push(n)
    })

    setAwardCategories(
      (cats || []).map((c) => {
        const list = byCategory[c.id] || []
        return {
          id: c.id,
          title: c.title,
          description: c.description || '',
          requirements: c.requirements || '',
          deadline: c.deadline,
          isOpen: c.is_open !== false,
          createdBy: c.created_by,
          createdAt: c.created_at,
          nominations: list,
          nominationCount: list.length
        }
      })
    )
    setAwardsLoading(false)
  }

  async function createAwardCategory(fields) {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.role !== 'admin') return { error: 'Only admins can add award categories' }
    if (!fields.title?.trim()) return { error: 'Category title is required' }
    if (!fields.deadline) return { error: 'Set a nomination deadline' }

    const { error } = await supabase.from('award_categories').insert({
      title: fields.title.trim(),
      description: fields.description?.trim() || '',
      requirements: fields.requirements?.trim() || '',
      deadline: new Date(fields.deadline).toISOString(),
      is_open: fields.isOpen !== false,
      created_by: userId
    })

    if (error) return { error: error.message }
    await fetchAwards()
    return { success: true }
  }

  async function updateAwardCategory(categoryId, fields) {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.role !== 'admin') return { error: 'Only admins can edit award categories' }
    if (!fields.title?.trim()) return { error: 'Category title is required' }
    if (!fields.deadline) return { error: 'Set a nomination deadline' }

    const { error } = await supabase
      .from('award_categories')
      .update({
        title: fields.title.trim(),
        description: fields.description?.trim() || '',
        requirements: fields.requirements?.trim() || '',
        deadline: new Date(fields.deadline).toISOString(),
        is_open: fields.isOpen !== false,
        updated_at: new Date().toISOString()
      })
      .eq('id', categoryId)

    if (error) return { error: error.message }
    await fetchAwards()
    return { success: true }
  }

  async function deleteAwardCategory(categoryId) {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.role !== 'admin') return { error: 'Only admins can delete award categories' }
    const { error } = await supabase.from('award_categories').delete().eq('id', categoryId)
    if (error) return { error: error.message }
    await fetchAwards()
    return { success: true }
  }

  async function submitAwardNomination(fields) {
    if (!userId) return { error: 'Not logged in' }
    if (!fields.categoryId) return { error: 'Pick an award category' }
    if (!fields.nomineeName?.trim()) return { error: 'Nominee name is required' }
    if (!fields.reason?.trim()) return { error: 'Tell us why they deserve the award' }

    const { error } = await supabase.from('award_nominations').insert({
      category_id: fields.categoryId,
      nominee_name: fields.nomineeName.trim(),
      nominee_type: fields.nomineeType || 'Artist',
      reason: fields.reason.trim(),
      link: fields.link?.trim() || null,
      nominated_by: userId
    })

    if (error) {
      if (error.code === '23505') return { error: 'That nominee is already on this category’s list.' }
      return { error: error.message }
    }
    await fetchAwards()
    return { success: true }
  }

  async function setAwardNominationStatus(nominationId, status) {
    if (!userId) return { error: 'Not logged in' }
    if (profile?.role !== 'admin') return { error: 'Only admins can moderate nominations' }
    const { error } = await supabase
      .from('award_nominations')
      .update({ status })
      .eq('id', nominationId)

    if (error) return { error: error.message }
    await fetchAwards()
    return { success: true }
  }

  async function deleteAwardNomination(nominationId) {
    if (!userId) return { error: 'Not logged in' }
    const { error } = await supabase.from('award_nominations').delete().eq('id', nominationId)
    if (error) return { error: error.message }
    await fetchAwards()
    return { success: true }
  }

  async function fetchBandMessages(bandId) {
    if (!userId) return []
    const { data, error } = await supabase
      .from('band_messages')
      .select('*, profiles:sender_id(name, avatar_url, swatch)')
      .eq('band_id', bandId)
      .order('created_at', { ascending: true })
      .limit(200)

    if (error) {
      console.error('Fetch band messages error', error)
      return []
    }
    return (data || []).map(m => ({
      ...m,
      author: m.profiles ? { name: m.profiles.name, avatarUrl: m.profiles.avatar_url, swatch: m.profiles.swatch } : null
    }))
  }

  async function sendBandMessage(bandId, text) {
    if (!userId) return { error: 'Not logged in' }
    if (!text.trim()) return { error: 'Message cannot be empty' }
    const { data, error } = await supabase
      .from('band_messages')
      .insert({ band_id: bandId, sender_id: userId, text: text.trim() })
      .select()
      .single()

    if (error) return { error: error.message }
    return { success: true, message: data }
  }

  const unreadCount = useMemo(() => {
    let count = notifications.filter((n) => !n.read).length
    const last = profile?.lastRewardAt ? new Date(profile.lastRewardAt) : null
    const isRewardAvailable = profile && (!last || (new Date() - last) > 24 * 60 * 60 * 1000)
    if (isRewardAvailable) count += 1
    return count
  }, [notifications, profile])

  const value = {
    configured: isSupabaseConfigured,
    sessionLoading,
    session,
    userId,
    signUp,
    signIn,
    sendPasswordReset,
    signOut,
    deleteAccount,

    profile,
    profileLoading,
    setProfile,
    setProfileState,
    uploadAvatar,
    uploadAvatarFile,

    musicians,
    musiciansLoading,
    swipesMap,
    swipe,

    matches,
    matchesLoading,
    sendMessage,
    sendVoiceMessage,
    fetchMessageReactions,
    toggleMessageReaction,

    gigs,
    gigsLoading,
    postGig,
    updateGig,
    deleteGig,
    applications,
    applyToGig,
    fetchGigApplicants,

    gearListings,
    gearLoading,
    fetchGearListings,
    postGearListing,
    markGearSold,
    deleteGearListing,
    expressGearInterest,

    beats,
    beatsLoading,
    fetchBeats,
    postBeat,
    markBeatSold,
    deleteBeat,
    expressBeatInterest,

    splits,
    splitsLoading,
    fetchSplits,
    createSplit,
    updateSplit,
    deleteSplit,

    tutorials,
    tutorialsLoading,
    fetchTutorials,
    createTutorial,
    updateTutorial,
    deleteTutorial,

    notifications,
    unreadCount,
    notifPermission,
    requestNotificationPermission,
    markNotificationRead,
    markAllNotificationsRead,
    matchToast,

    // Audio Feed
    fetchAllSamples,
    toggleLikeSample,
    megaLike,
    addCommentToSample,
    fetchCommentsForSample,
    toggleLikeComment,
    deleteComment,

    // Follows
    toggleFollowUser,
    isFollowingUser,

    // Profile viewing
    fetchProfileById,
    fetchSamplesByUserId,
    fetchUserStats,
    givePointsToMatch,
    useMegaphone,
    billboard,
    purchaseBillboard,
    watchAdForCoins,
    boostArtistWithAd,
    fetchSeasonOverview,
    fetchArtistRewards,
    fetchDailyBoostCount,
    updateArtistTipDetails,
    requestCreatorPayout,
    collectDailyReward,
    getMyReferralCode,
    redeemReferral,
    myPracticeStreak,
    logPractice,
    saveVocalProfile,
    fetchVocalLessons,
    fetchVocalPracticeLogs,
    logVocalPractice,
    leaveGigReview,
    fetchGigReviews,
    fetchMyGigReview,
    fetchUserReviews,
    tipUser,
    fetchActiveStories,
    postStory,
    deleteStory,
    boostGig,
    fetchRsvps,
    rsvpGig,
    unrsvpGig,
    fetchSetlist,
    addSetlistSong,
    deleteSetlistSong,
    fetchBandAvailability,
    setAvailability,
    unmatch,
    blockUser,
    sendAdminInvite,
    respondToInvite,
    fetchMyInvitations,
    fetchCommunityMessages,
    sendCommunityMessage,
    fetchCommunityReactions,
    toggleCommunityReaction,
    fetchDirectConversations,
    fetchDirectMessages,
    sendDirectMessage,
    markDirectMessagesRead,
    createPost,
    sendHireRequest,
    sendCollabRequest,
    sendDuetInvite,
    notifyDuetComplete,
    respondToRequest,

    // Bands
    fetchBands,
    fetchBandById,
    createBand,
    inviteBandMember,
    respondToBandInvite,
    removeBandMember,
    updateBandMemberRole,
    updateBand,
    updateBandStatus,
    updateAccountType,
    fetchBandMessages,
    sendBandMessage,

    // Missing Sound TV
    fetchTvSlots,
    createTvSlot,
    setTvSlotLive,
    deleteTvSlot,

    // Events + nomination awards
    events,
    eventsLoading,
    fetchEvents,
    createEvent,
    updateEvent,
    deleteEvent,
    awardCategories,
    awardsLoading,
    fetchAwards,
    createAwardCategory,
    updateAwardCategory,
    deleteAwardCategory,
    submitAwardNomination,
    setAwardNominationStatus,
    deleteAwardNomination
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

function timeAgoShort(iso) {
  const diffMs = Date.now() - new Date(iso).getTime()
  const min = Math.round(diffMs / 60000)
  if (min < 1) return 'Just now'
  if (min < 60) return `${min}m ago`
  const hr = Math.round(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.round(hr / 24)
  return `${day}d ago`
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}

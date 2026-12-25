import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Heart, LockKeyhole, Link2, Play, Pause, Square, SkipBack, SkipForward,
  Users, Send, Copy, Clapperboard, WifiOff, Volume2, VolumeX, Maximize,
  Subtitles, Settings2, RotateCcw, RotateCw, Upload, X, PauseCircle, CornerUpLeft
} from 'lucide-react';

const envReady = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
const supabase = envReady ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY) : null;
const MAX_SUBTITLE_BYTES = 180 * 1024;
const MOVIE_TITLES = [
  'Love & other drugs', 'My fault', 'People we met on vacation',
  'How to lose a guy in 10 days', 'The end of the fucking world',
  'Spider-man: Brand new day', 'Drive: the pretenders', 'Frankenstein',
  'Resident Evil 2026', 'The love hypothesis', 'Game night'
];
const LOBBY_TITLES = Array.from({ length: 66 }, (_, i) => ({
  title: MOVIE_TITLES[i % MOVIE_TITLES.length],
  style: {
    top: `${(Math.floor(i / 2) + 0.5) * (100 / 33)}%`,
    left: `${(i % 2) * 50 + 1}%`,
    transform: `translateY(-50%) rotate(${((i * 7) % 9) - 4}deg)`,
    fontSize: `${10 + (i % 3)}px`,
    opacity: 0.16 + (i % 3) * 0.025
  }
}));
const ROOM_DECORATIONS = Array.from({ length: 76 }, (_, i) => ({
  emoji: ['🍓', '🍒', '🦊', '✦', '✧', '⋆', '🍓', '🍒'][i % 8],
  style: {
    top: `${(i * 43 + Math.floor(i / 9) * 11) % 98}%`,
    left: `${(i * 67 + Math.floor(i / 7) * 5) % 98}%`,
    transform: `rotate(${(i * 23) % 50 - 25}deg)`,
    fontSize: `${13 + (i % 4) * 5}px`,
    opacity: 0.15 + (i % 4) * 0.045
  }
}));

function roomFromUrl() { return new URLSearchParams(location.search).get('room') || ''; }
function makeRoom() { return Math.random().toString(36).slice(2, 9).toUpperCase(); }
function parseVideo(raw) {
  const value = raw.trim();
  if (!value) return { type: 'none', url: '' };
  try {
    const u = new URL(value);
    if (u.hostname.includes('youtu.be') || u.hostname.includes('youtube.com')) {
      let id = u.hostname.includes('youtu.be') ? u.pathname.slice(1) : u.searchParams.get('v');
      if (!id && u.pathname.includes('/embed/')) id = u.pathname.split('/embed/')[1];
      return id ? { type: 'youtube', id, url: value } : { type: 'unsupported', url: value };
    }
    if (/\.(mp4|webm|ogg|m3u8|mkv)(\?|$)/i.test(u.pathname + u.search)) return { type: 'direct', url: value };
    return { type: 'external', url: value };
  } catch { return { type: 'invalid', url: value }; }
}
function toVtt(source, filename) {
  const isVtt = /\.vtt$/i.test(filename || '');
  let text = source.replace(/^\uFEFF/, '').replace(/\r/g, '').trim();
  if (isVtt) return text.startsWith('WEBVTT') ? text : `WEBVTT\n\n${text}`;
  const lines = text.split('\n');
  const output = ['WEBVTT', ''];
  for (const line of lines) {
    const timing = line.match(/^\s*(\d{1,2}:\d{2}:\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2})[,.](\d{3})(.*)$/);
    if (timing) output.push(`${timing[1]}.${timing[2]} --> ${timing[3]}.${timing[4]}${timing[5]}`);
    else if (/^\s*\d+\s*$/.test(line)) continue;
    else output.push(line);
  }
  return output.join('\n');
}
function adjustVtt(vtt, offset) {
  if (!offset) return vtt;
  return vtt.replace(/(\d{1,2}:\d{2}:\d{2})\.(\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2})\.(\d{3})/g, (_, a, am, b, bm) => {
    const fmt = value => {
      const ms = Math.max(0, Math.round(value * 1000));
      const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
      const m = String(Math.floor(ms % 3600000 / 60000)).padStart(2, '0');
      const s = String(Math.floor(ms % 60000 / 1000)).padStart(2, '0');
      const milli = String(ms % 1000).padStart(3, '0');
      return `${h}:${m}:${s}.${milli}`;
    };
    const seconds = t => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + s; };
    return `${fmt(seconds(a) + Number(am) / 1000 + offset)} --> ${fmt(seconds(b) + Number(bm) / 1000 + offset)}`;
  });
}

export default function App() {
  const [room, setRoom] = useState(roomFromUrl());
  const [password, setPassword] = useState('');
  const [joined, setJoined] = useState(false);
  const [name, setName] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [activeVideo, setActiveVideo] = useState('');
  const [activeSubtitle, setActiveSubtitle] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [chatSize, setChatSize] = useState({ width: 320, height: 520 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const controlsTimerRef = useRef(null);
  const chatInputRef = useRef(null);
  function revealPlayerControls() {
    setControlsVisible(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    if (document.fullscreenElement) controlsTimerRef.current = setTimeout(() => setControlsVisible(false), 3000);
  }
  const chatResizeStart = useRef(null);
  function startChatResize(e) {
    e.preventDefault();
    const rect = e.currentTarget.parentElement.getBoundingClientRect();
    chatResizeStart.current = { x: e.clientX, y: e.clientY, width: rect.width, height: rect.height };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function moveChatResize(e) {
    const start = chatResizeStart.current;
    if (!start) return;
    setChatSize({
      width: Math.max(190, Math.min(window.innerWidth * 0.48, start.width + start.x - e.clientX)),
      height: Math.max(180, Math.min(window.innerHeight * 0.9, start.height + e.clientY - start.y))
    });
  }
  const [online, setOnline] = useState(1);
  const [status, setStatus] = useState('not-connected');
  const [syncState, setSyncState] = useState({ playing: false, time: 0, updatedAt: 0, rate: 1 });
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [showSubtitleSettings, setShowSubtitleSettings] = useState(false);
  const videoRef = useRef(null);
  const channelRef = useRef(null);
  const applyingRemote = useRef(false);
  const subtitleInputRef = useRef(null);
  const messagesRef = useRef(null);
  const nearBottomRef = useRef(true);
  const parsed = parseVideo(activeVideo);
  useEffect(() => {
    const update = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      setControlsVisible(true);
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
      if (active) controlsTimerRef.current = setTimeout(() => setControlsVisible(false), 3000);
    };
    document.addEventListener('fullscreenchange', update);
    return () => { document.removeEventListener('fullscreenchange', update); if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current); };
  }, []);
  useEffect(() => {
    const box = messagesRef.current;
    if (box && nearBottomRef.current) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
  }, [messages]);
  const vttText = useMemo(() => activeSubtitle?.text ? adjustVtt(toVtt(activeSubtitle.text, activeSubtitle.name), activeSubtitle.offset || 0) : '', [activeSubtitle]);
  const subtitleUrl = useMemo(() => vttText ? URL.createObjectURL(new Blob([vttText], { type: 'text/vtt;charset=utf-8' })) : '', [vttText]);
  useEffect(() => () => { if (subtitleUrl) URL.revokeObjectURL(subtitleUrl); }, [subtitleUrl]);
  const roomDataRef = useRef({ activeVideo, activeSubtitle, syncState });
  roomDataRef.current = { activeVideo, activeSubtitle, syncState };

  function getPlaybackSnapshot() {
    const el = videoRef.current;
    const latest = roomDataRef.current.syncState;
    return {
      playing: el ? !el.paused : latest.playing,
      time: el ? el.currentTime : latest.time,
      updatedAt: Date.now(),
      rate: el ? el.playbackRate : latest.rate || 1
    };
  }
  async function broadcast(event, payload) {
    if (channelRef.current) {
      try { await channelRef.current.send({ type: 'broadcast', event, payload }); }
      catch (err) { console.error('Realtime send failed', err); }
    }
  }
  async function sendRoomSnapshot() {
    const latest = roomDataRef.current;
    await broadcast('room-state', { video: latest.activeVideo, subtitle: latest.activeSubtitle, playback: getPlaybackSnapshot(), sentAt: Date.now() });
  }

  useEffect(() => {
    if (!joined || !supabase || !room) return;
    const presenceKey = crypto.randomUUID();
    const channel = supabase.channel(`cinema-${room}`, { config: { broadcast: { self: false }, presence: { key: presenceKey } } });
    channel
      .on('broadcast', { event: 'sync' }, ({ payload }) => {
        if (!payload) return;
        if (payload.kind === 'video') {
          setActiveVideo(payload.url || '');
          setSyncState(payload.playback || { playing: false, time: 0, updatedAt: Date.now(), rate: 1 });
        }
        if (payload.kind === 'playback') setSyncState(payload.state);
        if (payload.kind === 'subtitle') setActiveSubtitle(payload.subtitle || null);
        if (payload.kind === 'chat' && payload.message) setMessages(old => [...old, payload.message].slice(-100));
      })
      .on('broadcast', { event: 'state-request' }, async () => { await sendRoomSnapshot(); })
      .on('broadcast', { event: 'room-state' }, ({ payload }) => {
        if (!payload) return;
        setActiveVideo(payload.video || '');
        if (payload.video) setVideoUrl(payload.video);
        setActiveSubtitle(payload.subtitle || null);
        if (payload.playback) setSyncState(payload.playback);
      })
      .on('presence', { event: 'sync' }, () => setOnline(Object.keys(channel.presenceState()).length))
      .subscribe(async s => {
        setStatus(s);
        if (s === 'SUBSCRIBED') {
          await channel.track({ name, joinedAt: Date.now() });
          await channel.send({ type: 'broadcast', event: 'state-request', payload: { requester: presenceKey } });
        }
      });
    channelRef.current = channel;
    // One deterministic room leader sends a lightweight heartbeat to correct playback drift.
    const heartbeat = setInterval(() => {
      const members = Object.keys(channel.presenceState()).sort();
      if (members[0] === presenceKey && roomDataRef.current.activeVideo) {
        channel.send({ type: 'broadcast', event: 'sync', payload: { kind: 'playback', state: getPlaybackSnapshot() } });
      }
    }, 5000);
    return () => { clearInterval(heartbeat); supabase.removeChannel(channel); channelRef.current = null; };
  // Snapshot is deliberately read from refs/state at event time; channel is recreated only for room identity.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined, room, name]);

  useEffect(() => {
    if (parsed.type !== 'direct' || !videoRef.current) return;
    const el = videoRef.current;
    applyingRemote.current = true;
    const target = syncState.time + (syncState.playing ? Math.max(0, (Date.now() - syncState.updatedAt) / 1000) * (syncState.rate || 1) : 0);
    if (Number.isFinite(target) && Math.abs(el.currentTime - target) > 1.25) {
      try { el.currentTime = Math.min(target, Number.isFinite(el.duration) ? el.duration || target : target); } catch {}
    }
    el.playbackRate = syncState.rate || 1;
    if (syncState.playing) el.play().catch(() => {}); else el.pause();
    const timer = setTimeout(() => { applyingRemote.current = false; }, 450);
    return () => clearTimeout(timer);
  }, [syncState, activeVideo, parsed.type]);

  function enterRoom(e) {
    e.preventDefault();
    if (!room.trim() || !name.trim() || !password.trim()) return;
    const id = room.trim().toUpperCase();
    setRoom(id);
    history.replaceState({}, '', `?room=${encodeURIComponent(id)}`);
    setJoined(true);
  }
  function startRoom() {
    const id = makeRoom(); setRoom(id); history.replaceState({}, '', `?room=${id}`);
  }
  async function loadVideo(e) {
    e.preventDefault();
    const p = parseVideo(videoUrl);
    if (p.type === 'invalid' || p.type === 'none' || p.type === 'unsupported') return alert('Please enter a valid supported video URL.');
    if (p.type === 'external') return alert('This website does not expose a direct or embeddable player URL. Try its official embed/share option, if available.');
    setActiveVideo(videoUrl.trim());
    setSyncState({ playing: false, time: 0, updatedAt: Date.now(), rate: 1 });
    await broadcast('sync', { kind: 'video', url: videoUrl.trim(), playback: { playing: false, time: 0, updatedAt: Date.now(), rate: 1 } });
  }
  async function sendPlayback(playing = undefined) {
    if (applyingRemote.current) return;
    const snap = getPlaybackSnapshot();
    if (typeof playing === 'boolean') snap.playing = playing;
    setSyncState(snap);
    await broadcast('sync', { kind: 'playback', state: snap });
  }
  async function seekTo(value) {
    const el = videoRef.current; if (!el) return;
    el.currentTime = Math.max(0, Math.min(Number(value), Number.isFinite(el.duration) ? el.duration : Number(value)));
    setCurrentTime(el.currentTime);
  }
  async function togglePlay() {
    const el = videoRef.current; if (!el) return;
    if (el.paused) { try { await el.play(); } catch { alert('برای شروع پخش، یک بار داخل خود پلیر کلیک کن.'); } }
    else el.pause();
  }
  async function stopVideo() {
    // Soft stop: pause in place so Play resumes from the same timestamp.
    const el = videoRef.current; if (!el) return;
    el.pause();
    await sendPlayback(false);
  }
  async function skip(seconds) {
    const el = videoRef.current; if (!el) return;
    await seekTo(el.currentTime + seconds);
    await sendPlayback(!el.paused);
  }
  async function changeRate(rate) {
    const el = videoRef.current; if (!el) return;
    el.playbackRate = Number(rate); await sendPlayback(!el.paused);
  }
  async function changeVolume(value) {
    const el = videoRef.current; if (!el) return;
    const v = Number(value); el.volume = v; setVolume(v); setMuted(v === 0); el.muted = v === 0;
  }
  async function toggleMute() {
    const el = videoRef.current; if (!el) return;
    el.muted = !el.muted; setMuted(el.muted);
  }
  async function fullscreen() {
    const target = videoRef.current?.closest('.watch-layout');
    if (!target) return;
    try { if (!document.fullscreenElement) await target.requestFullscreen(); else await document.exitFullscreen(); } catch {}
  }
  async function loadSubtitle(file) {
    if (!file) return;
    if (!/\.(srt|vtt)$/i.test(file.name)) return alert('Please choose an .srt or .vtt subtitle file.');
    if (file.size > MAX_SUBTITLE_BYTES) return alert('This subtitle is larger than 180 KB. Please use a smaller subtitle file so it can be shared in the room.');
    const text = await file.text();
    const subtitle = { name: file.name, text, offset: 0, size: file.size, style: { fontSize: 22, color: '#ffffff', background: 'rgba(0,0,0,.72)' } };
    setActiveSubtitle(subtitle);
    await broadcast('sync', { kind: 'subtitle', subtitle });
  }
  async function updateSubtitle(patch) {
    if (!activeSubtitle) return;
    const updated = { ...activeSubtitle, ...patch, style: { ...activeSubtitle.style, ...(patch.style || {}) } };
    setActiveSubtitle(updated);
    await broadcast('sync', { kind: 'subtitle', subtitle: updated });
  }
  async function removeSubtitle() {
    setActiveSubtitle(null);
    await broadcast('sync', { kind: 'subtitle', subtitle: null });
  }
  function replyToMessage(message) {
    setReplyTo(message);
    requestAnimationFrame(() => chatInputRef.current?.focus());
  }
  function addEmoji(emoji) {
    setDraft(value => `${value}${emoji}`);
  }
  async function sendChat(e) {
    e.preventDefault(); if (!draft.trim()) return;
    const message = { id: crypto.randomUUID(), name, text: draft.trim(), at: Date.now(), replyTo: replyTo ? { id: replyTo.id, name: replyTo.name, text: replyTo.text } : null };
    setMessages(old => [...old, message]); setDraft(''); setReplyTo(null);
    await broadcast('sync', { kind: 'chat', message });
  }
  async function copyInvite() {
    await navigator.clipboard.writeText(`${location.origin}${location.pathname}?room=${room}`);
    alert('Invite link copied. Share the room code and password privately.');
  }
  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return '00:00';
    const s = Math.floor(seconds); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = s % 60;
    return h ? `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}` : `${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}`;
  }

  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-icon"><Clapperboard size={18}/></span> OUR LITTLE CINEMA</a><span className="private"><LockKeyhole size={13}/> PRIVATE SPACE</span></header>
    {!joined ? <section className="welcome">
      <div className="lobby-title-wall" aria-hidden="true">{LOBBY_TITLES.map((item, i) => <span key={i} style={item.style}>{item.title}</span>)}</div>
      <div className="hero-art"><div className="glow"/><div className="seat seat-one"/><div className="seat seat-two"/><div className="screen"><Heart size={34}/><span>just us tonight</span></div></div>
      <p className="eyebrow">A LITTLE WORLD FOR TWO</p><h1>Distance means<br/><em>nothing</em> tonight.</h1>
      <p className="intro">Your own little cinema. One room, one movie, two hearts.</p>
      {!envReady && <div className="notice"><WifiOff size={16}/> Add your Supabase project settings to enable live rooms between devices. Preview mode only works locally.</div>}
      <form className="join-card" onSubmit={enterRoom}>
        <label>Your name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" required maxLength={30}/></label>
        <label>Room code<input value={room} onChange={e=>setRoom(e.target.value.toUpperCase())} placeholder="Enter room code" required maxLength={20}/></label>
        <label>Shared password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your secret password" required/></label>
        <button className="primary" type="submit">Enter our cinema <Heart size={16}/></button>
        <button className="secondary" type="button" onClick={startRoom}>Create a new room</button>
      </form>
      <p className="tiny">Invite-only · Made for two · Keep the popcorn close</p>
    </section> : <section className="cinema">
      <div className="room-head"><div><p className="eyebrow">YOUR PRIVATE ROOM</p><h1>Tonight, just us. <Heart className="inline-heart" size={24}/></h1><p className="room-sub">Room <b>{room}</b> · {online} participant{online===1?'':'s'} online · <span className={status==='SUBSCRIBED'?'connected':'disconnected'}>{status==='SUBSCRIBED'?'CONNECTED':'CONNECTING'}</span></p></div><button className="icon-button" onClick={copyInvite}><Copy size={16}/> Copy invite</button></div>
      {!envReady && <div className="notice"><WifiOff size={16}/> Supabase is not configured. Playback sync and chat between devices are unavailable until setup is complete.</div>}
      <div className="room-sprinkles" aria-hidden="true">{ROOM_DECORATIONS.map((item, i) => <span key={i} style={item.style}>{item.emoji}</span>)}</div>
      <div className="watch-layout"><div className="theater">
        <div className={`screen-player${isFullscreen && !controlsVisible ? ' controls-hidden' : ''}`} id="movie-screen" onPointerMove={revealPlayerControls} onPointerDown={revealPlayerControls} onTouchStart={revealPlayerControls}>
          {!activeVideo ? <div className="empty-screen"><Clapperboard size={42}/><h2>Choose tonight's movie</h2><p>Paste a direct video link or a YouTube link below.</p></div> :
          parsed.type === 'youtube' ? <iframe title="YouTube movie" src={`https://www.youtube-nocookie.com/embed/${parsed.id}?enablejsapi=1&playsinline=1&controls=1`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/> :
          parsed.type === 'direct' ? <video key={parsed.url} ref={videoRef} src={parsed.url} playsInline preload="metadata" style={{'--subtitle-font-size': `${activeSubtitle?.style?.fontSize || 22}px`, '--subtitle-color': activeSubtitle?.style?.color || '#ffffff', '--subtitle-background': activeSubtitle?.style?.background || 'rgba(0,0,0,.72)'}} onLoadedMetadata={e=>{setDuration(e.currentTarget.duration || 0);}} onError={()=>alert('این مرورگر نتوانست فایل را پخش کند. ممکن است کدک فایل پشتیبانی نشود؛ مخصوصاً در فایل‌های MKV.')}  onDurationChange={e=>setDuration(e.currentTarget.duration || 0)} onTimeUpdate={e=>setCurrentTime(e.currentTarget.currentTime)} onPlay={()=>sendPlayback(true)} onPause={()=>sendPlayback(false)} onSeeked={()=>sendPlayback(!videoRef.current?.paused)} onRateChange={()=>sendPlayback(!videoRef.current?.paused)}>
            {subtitleUrl && <track key={subtitleUrl} kind="subtitles" src={subtitleUrl} srcLang="und" label={activeSubtitle?.name || 'Subtitles'} default/>}
          </video> : <div className="empty-screen"><p>This link cannot be embedded here.</p><a href={parsed.url} target="_blank" rel="noreferrer">Open source website</a></div>}
          {parsed.type === 'direct' && activeVideo && <div className="player-controls">
          <div className="timeline-row"><span>{formatTime(currentTime)}</span><input aria-label="Seek video" className="timeline" type="range" min="0" max={duration || 0} step="0.1" value={Math.min(currentTime, duration || 0)} onChange={e=>seekTo(e.target.value)} disabled={!duration}/><span>{formatTime(duration)}</span></div>
          <div className="control-row">
            <div className="control-group"><button title="Back 10 seconds" onClick={()=>skip(-10)}><RotateCcw size={18}/><small>10</small></button><button title="Play or pause" onClick={togglePlay}>{syncState.playing ? <Pause size={21}/> : <Play size={21}/>}</button><button title="Forward 10 seconds" onClick={()=>skip(10)}><RotateCw size={18}/><small>10</small></button><button title="Pause and keep position" onClick={stopVideo}><PauseCircle size={18}/></button></div>
            <div className="control-group secondary-controls"><button title="Mute" onClick={toggleMute}>{muted ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button><input aria-label="Volume" className="volume" type="range" min="0" max="1" step="0.05" value={muted?0:volume} onChange={e=>changeVolume(e.target.value)}/><select aria-label="Playback speed" value={videoRef.current?.playbackRate || syncState.rate || 1} onChange={e=>changeRate(e.target.value)}><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select><button title="Fullscreen" onClick={fullscreen}><Maximize size={18}/></button></div>
          </div>
          <div className="subtitle-toolbar"><div className="subtitle-name"><Subtitles size={16}/>{activeSubtitle ? activeSubtitle.name : 'No subtitle selected'}</div><div className="control-group"><button onClick={()=>subtitleInputRef.current?.click()}><Upload size={15}/> Add subtitle</button><input ref={subtitleInputRef} type="file" accept=".srt,.vtt,text/vtt,application/x-subrip" hidden onChange={e=>{loadSubtitle(e.target.files?.[0]);e.target.value='';}}/>{activeSubtitle && <><button onClick={()=>setShowSubtitleSettings(v=>!v)}><Settings2 size={15}/> Settings</button><button title="Remove subtitle" onClick={removeSubtitle}><X size={15}/></button></>}</div></div>
          {showSubtitleSettings && activeSubtitle && <div className="subtitle-settings"><label>Text size <select value={activeSubtitle.style?.fontSize || 22} onChange={e=>updateSubtitle({style:{fontSize:Number(e.target.value)}})}><option value="16">Small</option><option value="20">Medium</option><option value="24">Large</option><option value="30">Extra large</option></select></label><label>Text color <input type="color" value={activeSubtitle.style?.color || '#ffffff'} onChange={e=>updateSubtitle({style:{color:e.target.value}})}/></label><label>Subtitle background <select value={activeSubtitle.style?.background || 'rgba(0,0,0,.72)'} onChange={e=>updateSubtitle({style:{background:e.target.value}})}><option value="rgba(0,0,0,.72)">Dark</option><option value="rgba(0,0,0,.35)">Light</option><option value="transparent">None</option></select></label><label>Subtitle delay <select value={activeSubtitle.offset || 0} onChange={e=>updateSubtitle({offset:Number(e.target.value)})}><option value="-3">-3 sec</option><option value="-2">-2 sec</option><option value="-1">-1 sec</option><option value="0">0 sec</option><option value="1">+1 sec</option><option value="2">+2 sec</option><option value="3">+3 sec</option></select></label></div>}
          </div>}
        </div>
        <form className="url-bar" onSubmit={loadVideo}><Link2 size={18}/><input value={videoUrl} onChange={e=>setVideoUrl(e.target.value)} placeholder="Paste a direct movie link (MP4, WebM, MKV*, M3U8 or YouTube)"/><button className="primary small" type="submit"><Play size={15}/> Load movie</button></form>
        <div className="supported"><span>SUPPORTED</span><b>MP4 / WebM</b><b>MKV* (codec-dependent)</b><b>Native HLS*</b><b>YouTube embed</b><b>SRT / VTT subtitles</b><small>*MKV playback depends on the video/audio codecs supported by the browser; many MKV files will need conversion to MP4 (H.264/AAC). HLS playback depends on browser support. YouTube uses its official embedded controls and is not synchronized by this custom control bar.</small></div>
      </div>
      <aside className="chat" style={{"--chat-width": `${chatSize.width}px`, "--chat-height": `${chatSize.height}px`}}><div className="chat-title"><div><h2>Little conversations</h2><p>Whisper while the movie plays.</p></div><span className="live"><i/> LIVE</span></div><div className="messages" ref={messagesRef} onScroll={e=>{const el=e.currentTarget;nearBottomRef.current=el.scrollHeight-el.scrollTop-el.clientHeight<75;}}>{messages.length===0?<div className="empty-chat">Send the first little message. ♡</div>:messages.map(m=><div className="message" key={m.id} onDoubleClick={()=>replyToMessage(m)} title="Double-click to reply">{m.replyTo && <div className="reply-preview"><b>{m.replyTo.name}</b><span dir="auto">{m.replyTo.text}</span></div>}<b>{m.name}</b><span dir="auto">{m.text}</span><button className="reply-button" type="button" title="Reply" onClick={()=>replyToMessage(m)}><CornerUpLeft size={13}/> Reply</button></div>)}</div><div className="emoji-row" aria-label="Quick emojis">{["❤️","🥰","😘","😂","😍","🍿","✨","💕","🤣","😭","👀","😔"].map(emoji=><button type="button" key={emoji} onClick={()=>addEmoji(emoji)}>{emoji}</button>)}</div>{replyTo && <div className="replying-to"><span>Replying to <b>{replyTo.name}</b>: {replyTo.text}</span><button type="button" onClick={()=>setReplyTo(null)} aria-label="Cancel reply"><X size={14}/></button></div>}<form className="chat-form" onSubmit={sendChat}><input ref={chatInputRef} dir="auto" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Say something sweet..." maxLength={500}/><button aria-label="Send message"><Send size={17}/></button></form><div className="chat-resize-grip" role="separator" aria-label="Resize chat panel" title="Drag to resize chat" onPointerDown={startChatResize} onPointerMove={moveChatResize} onPointerUp={()=>{chatResizeStart.current=null;}} onPointerCancel={()=>{chatResizeStart.current=null;}}/></aside>
      </div><p className="footnote">Direct video playback, seek, stop, speed and subtitle selection are synchronized between connected room members. Subtitle text is shared over the room's Realtime channel (maximum 180 KB). The starter's room/password gate is not secure authentication; use only with trusted invitees. YouTube and DRM-protected streaming services have provider-specific restrictions.</p>
    </section>}
    <footer>MADE WITH <Heart size={12} fill="currentColor"/> FOR TWO</footer>
  </main>;
}

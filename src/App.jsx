import React, { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Heart, LockKeyhole, Link2, Play, Users, Send, Copy, Clapperboard, Wifi, WifiOff } from 'lucide-react';

const envReady = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
const supabase = envReady ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY) : null;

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
    if (/\.(mp4|webm|ogg)(\?|$)/i.test(u.pathname + u.search) || /\.m3u8(\?|$)/i.test(u.pathname + u.search)) return { type: 'direct', url: value };
    return { type: 'external', url: value };
  } catch { return { type: 'invalid', url: value }; }
}

export default function App() {
  const [room, setRoom] = useState(roomFromUrl());
  const [password, setPassword] = useState('');
  const [joined, setJoined] = useState(false);
  const [name, setName] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [activeVideo, setActiveVideo] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [online, setOnline] = useState(1);
  const [status, setStatus] = useState('not-connected');
  const [syncState, setSyncState] = useState({ playing: false, time: 0, updatedAt: 0 });
  const videoRef = useRef(null);
  const channelRef = useRef(null);
  const applyingRemote = useRef(false);
  const parsed = parseVideo(activeVideo);

  useEffect(() => {
    if (!joined || !supabase || !room) return;
    const channel = supabase.channel(`cinema-${room}`, { config: { presence: { key: `${name}-${Math.random().toString(36).slice(2,6)}` } } });
    channel
      .on('broadcast', { event: 'sync' }, ({ payload }) => {
        if (!payload) return;
        if (payload.kind === 'video') setActiveVideo(payload.url);
        if (payload.kind === 'playback') setSyncState(payload.state);
        if (payload.kind === 'chat') setMessages(old => [...old, payload.message].slice(-100));
      })
      .on('presence', { event: 'sync' }, () => setOnline(Object.keys(channel.presenceState()).length))
      .subscribe(async s => {
        setStatus(s);
        if (s === 'SUBSCRIBED') await channel.track({ name });
      });
    channelRef.current = channel;
    return () => { supabase.removeChannel(channel); channelRef.current = null; };
  }, [joined, room, name]);

  async function broadcast(event, payload) {
    if (channelRef.current) await channelRef.current.send({ type: 'broadcast', event, payload });
  }
  function enterRoom(e) {
    e.preventDefault();
    if (!room.trim() || !name.trim() || !password.trim()) return;
    const id = room.trim().toUpperCase();
    setRoom(id);
    history.replaceState({}, '', `?room=${encodeURIComponent(id)}`);
    setJoined(true);
  }
  async function loadVideo(e) {
    e.preventDefault();
    const p = parseVideo(videoUrl);
    if (p.type === 'invalid' || p.type === 'none' || p.type === 'unsupported') return alert('Please enter a valid supported video URL.');
    if (p.type === 'external') return alert('This website does not expose a direct or embeddable player URL. Try its official embed/share option, if available.');
    setActiveVideo(videoUrl.trim());
    await broadcast('sync', { kind: 'video', url: videoUrl.trim() });
  }
  async function sendPlayback(playing) {
    if (applyingRemote.current) return;
    const time = parsed.type === 'direct' && videoRef.current ? videoRef.current.currentTime : syncState.time;
    const state = { playing, time, updatedAt: Date.now() };
    setSyncState(state);
    await broadcast('sync', { kind: 'playback', state });
  }
  async function sendChat(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    const message = { id: crypto.randomUUID(), name, text: draft.trim(), at: Date.now() };
    setMessages(old => [...old, message]);
    setDraft('');
    await broadcast('sync', { kind: 'chat', message });
  }
  async function copyInvite() {
    await navigator.clipboard.writeText(`${location.origin}${location.pathname}?room=${room}`);
    alert('Invite link copied.');
  }
  function startRoom() {
    const id = makeRoom();
    setRoom(id);
    history.replaceState({}, '', `?room=${id}`);
  }

  useEffect(() => {
    if (parsed.type !== 'direct' || !videoRef.current) return;
    const el = videoRef.current;
    applyingRemote.current = true;
    const target = syncState.time + (syncState.playing ? Math.max(0, (Date.now() - syncState.updatedAt) / 1000) : 0);
    if (Math.abs(el.currentTime - target) > 1.5) el.currentTime = target;
    if (syncState.playing) el.play().catch(() => {});
    else el.pause();
    const t = setTimeout(() => { applyingRemote.current = false; }, 250);
    return () => clearTimeout(t);
  }, [syncState, activeVideo]);

  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-icon"><Clapperboard size={18}/></span> OUR LITTLE CINEMA</a><span className="private"><LockKeyhole size={13}/> PRIVATE SPACE</span></header>
    {!joined ? <section className="welcome">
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
      <div className="room-head"><div><p className="eyebrow">YOUR PRIVATE ROOM</p><h1>Tonight, just us. <Heart className="inline-heart" size={24}/></h1><p className="room-sub">Room <b>{room}</b> · {online} participant{online===1?'':'s'} online</p></div><button className="icon-button" onClick={copyInvite}><Copy size={16}/> Copy invite</button></div>
      {!envReady && <div className="notice"><WifiOff size={16}/> Supabase is not configured. Playback sync and chat between devices are unavailable until setup is complete.</div>}
      <div className="theater">
        <div className="screen-player">
          {!activeVideo ? <div className="empty-screen"><Clapperboard size={42}/><h2>Choose tonight's movie</h2><p>Paste a direct video link or a YouTube link below.</p></div> :
          parsed.type === 'youtube' ? <iframe title="YouTube movie" src={`https://www.youtube-nocookie.com/embed/${parsed.id}?enablejsapi=1&playsinline=1`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/> :
          parsed.type === 'direct' ? <video ref={videoRef} src={parsed.url} controls playsInline onPlay={()=>sendPlayback(true)} onPause={()=>sendPlayback(false)} onSeeked={()=>sendPlayback(!videoRef.current?.paused)}/> :
          <div className="empty-screen"><p>This link cannot be embedded here.</p><a href={parsed.url} target="_blank" rel="noreferrer">Open source website</a></div>}
        </div>
        <form className="url-bar" onSubmit={loadVideo}><Link2 size={18}/><input value={videoUrl} onChange={e=>setVideoUrl(e.target.value)} placeholder="Paste a movie link (MP4, M3U8 or YouTube URL)"/><button className="primary small" type="submit"><Play size={15}/> Load movie</button></form>
        <div className="supported"><span>SUPPORTED</span><b>MP4 / WebM</b><b>M3U8*</b><b>YouTube</b><b>Allowed embeds</b><small>*HLS support depends on browser/player; this starter uses native playback.</small></div>
      </div>
      <aside className="chat"><div className="chat-title"><div><h2>Little conversations</h2><p>Whisper while the movie plays.</p></div><span className="live"><i/> LIVE</span></div><div className="messages">{messages.length===0?<div className="empty-chat">Send the first little message. ♡</div>:messages.map(m=><div className="message" key={m.id}><b>{m.name}</b><span>{m.text}</span></div>)}</div><form className="chat-form" onSubmit={sendChat}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Say something sweet..." maxLength={500}/><button aria-label="Send message"><Send size={17}/></button></form></aside>
      <p className="footnote">A small note: YouTube's embedded player has its own controls. Full synchronized YouTube playback is a next integration step using the official IFrame Player API.</p>
    </section>}
    <footer>MADE WITH <Heart size={12} fill="currentColor"/> FOR TWO</footer>
  </main>;
}
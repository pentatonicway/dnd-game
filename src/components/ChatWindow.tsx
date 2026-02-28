'use client';

import { useEffect, useRef } from 'react';
import type { GameMessage } from '@/types';

interface ChatWindowProps {
  messages: GameMessage[];
}

function DmMessage({ content }: { content: string }) {
  return (
    <div className="dm-message flex gap-3 pl-4 border-l-2 border-amber-600/40">
      <span className="text-amber-500/60 text-xs mt-0.5 select-none shrink-0">⚔</span>
      <p className="text-amber-200/90 italic leading-relaxed text-sm font-serif tracking-wide">
        {content}
      </p>
    </div>
  );
}

function SystemMessage({ content }: { content: string }) {
  return (
    <div className="system-message flex gap-2 items-start">
      <span className="text-stone-500 text-xs mt-0.5 select-none shrink-0">›</span>
      <p className="text-stone-400 font-mono text-xs leading-relaxed tracking-wider uppercase">
        {content}
      </p>
    </div>
  );
}

function PlayerMessage({ content }: { content: string }) {
  return (
    <div className="player-message flex justify-end">
      <div className="max-w-[80%] bg-stone-700/50 border border-stone-600/40 rounded-sm px-3 py-2">
        <p className="text-stone-100 text-sm leading-relaxed">{content}</p>
      </div>
    </div>
  );
}

export default function ChatWindow({ messages }: ChatWindowProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div
      className="chat-window flex-1 overflow-y-auto px-4 py-6 space-y-5 scroll-smooth"
      aria-label="Game messages"
      aria-live="polite"
      aria-atomic="false"
    >
      {messages.length === 0 && (
        <div className="flex items-center justify-center h-32">
          <p className="text-stone-600 italic text-sm font-serif">Your adventure awaits…</p>
        </div>
      )}

      {messages.map((msg) => (
        <div key={msg.id} data-role={msg.role}>
          {msg.role === 'dm'     && <DmMessage     content={msg.content} />}
          {msg.role === 'system' && <SystemMessage content={msg.content} />}
          {msg.role === 'player' && <PlayerMessage content={msg.content} />}
        </div>
      ))}

      {/* Scroll anchor */}
      <div ref={bottomRef} aria-hidden="true" />
    </div>
  );
}
